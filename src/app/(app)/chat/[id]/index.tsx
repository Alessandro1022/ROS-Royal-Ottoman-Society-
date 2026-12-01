import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { ChatHeader } from '@/components/chat/ChatHeader';
import { conversationTitle } from '@/components/chat/ChatListItem';
import { Composer, type ComposerHandle } from '@/components/chat/Composer';
import { MessageActionsSheet } from '@/components/chat/MessageActionsSheet';
import { MessageList } from '@/components/chat/MessageList';
import { TypingIndicator, typingLabel } from '@/components/chat/TypingIndicator';
import { IznikPattern } from '@/components/ottoman/IznikPattern';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { Sheet, SheetAction } from '@/components/ui/Sheet';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/States';
import { useBlocks } from '@/hooks/useBlocks';
import { useConversationSettings } from '@/hooks/useCommunity';
import { useConversation, useMembers } from '@/hooks/useConversation';
import { useConversationChannel } from '@/hooks/useConversationChannel';
import { useMarkRead } from '@/hooks/useMarkRead';
import { useMessageActions } from '@/hooks/useMessageActions';
import { useMessages } from '@/hooks/useMessages';
import { useLastSeen } from '@/hooks/usePresence';
import { useSendMessage } from '@/hooks/useSendMessage';
import { confirmAction } from '@/lib/dialogs';
import { AppError, errorKey } from '@/lib/errors';
import { pickImage, type ImageSource } from '@/lib/media';
import { useAuth, useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import type { Message } from '@/types/models';
import { formatLastSeen, formatMemberCount, isOnline } from '@/utils/format';
import { othersReadUntil } from '@/utils/messages';
import { afterSheetClose } from '@/lib/ui';

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversationId = id ?? '';
  const router = useRouter();
  const { userId, profile } = useMe();
  const { isStaff } = useAuth();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const toast = useToast();

  const conversation = useConversation(conversationId);
  const members = useMembers(conversationId);
  const info = conversation.data;
  const settings = useConversationSettings(conversationId);
  const messagesQuery = useMessages(conversationId, info?.cleared_at, !!info);
  const { messages } = messagesQuery;

  const isGroup = info?.kind === 'group';
  const otherId = !isGroup ? info?.other_user_id ?? null : null;
  const lastSeen = useLastSeen(otherId);
  const { blockedIds } = useBlocks(userId);

  const { typing, sendTyping } = useConversationChannel({
    conversationId,
    myId: userId,
    myName: profile?.display_name ?? '',
  });
  const { sendText, sendImage, retry } = useSendMessage(conversationId, userId);
  const actions = useMessageActions(conversationId, userId);
  useMarkRead(conversationId, userId, messages[0]);

  const composerRef = useRef<ComposerHandle>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [selected, setSelected] = useState<{ message: Message; openedAt: number } | null>(null);
  const openActions = useCallback((message: Message) => setSelected({ message, openedAt: Date.now() }), []);
  const [attachOpen, setAttachOpen] = useState(false);

  // Namn för en avsändare: null om personen inte (längre) är känd här.
  const lookupName = useCallback(
    (senderId: string | null): string | null => {
      if (!senderId) return null;
      if (senderId === userId) return t('common.you');
      const member = members.byId.get(senderId);
      if (member?.profile?.display_name) return member.profile.display_name;
      if (!isGroup && senderId === info?.other_user_id && info.other_display_name) return info.other_display_name;
      return null;
    },
    [info, isGroup, members.byId, t, userId],
  );

  const nameOf = useCallback(
    (senderId: string | null) => lookupName(senderId) ?? (senderId ? t('system.someone') : t('common.deletedAccount')),
    [lookupName, t],
  );

  const readUntil = useMemo(() => othersReadUntil(members.data, userId), [members.data, userId]);

  const blockedByMe = !!otherId && blockedIds.has(otherId);
  const otherGone = !isGroup && !!info && !info.other_user_id;
  const myRole = info?.my_role;
  const canModerate = isStaff || (isGroup && myRole === 'admin');
  // Kanaler: bara gruppens administratörer och appens personal skriver.
  const channelLocked = isGroup && settings.data?.admins_only === true && !canModerate;
  const canWrite = !!info && !blockedByMe && !otherGone && !channelLocked;

  const subtitle = useMemo(() => {
    const typingText = typingLabel(typing, t);
    if (typingText) return { text: typingText, highlight: true };
    if (isGroup) return { text: formatMemberCount(info?.member_count ?? 0, locale, t), highlight: false };
    if (lastSeen.data) return { text: formatLastSeen(lastSeen.data, locale, t), highlight: isOnline(lastSeen.data) };
    return { text: info?.other_username ? `@${info.other_username}` : '', highlight: false };
  }, [info, isGroup, lastSeen.data, locale, t, typing]);

  const openInfo = () => router.push(`/chat/${conversationId}/info`);

  const handleSend = (text: string) => {
    if (editing) {
      void actions.edit(editing, text);
      setEditing(null);
      return;
    }
    sendText(text, replyTo);
    setReplyTo(null);
  };

  const attach = async (source: ImageSource) => {
    setAttachOpen(false);
    try {
      // Låt bottenpanelen stängas innan systemets bildväljare öppnas (krävs på iOS).
      await new Promise<void>((resolve) => afterSheetClose(resolve, Platform.OS === 'ios' ? 450 : 0));
      const asset = await pickImage(source);
      if (!asset) return;
      const reply = replyTo;
      setReplyTo(null);
      await sendImage(asset.uri, '', reply);
    } catch (error) {
      toast.show(t(error instanceof AppError ? error.key : errorKey(error)), 'error');
    }
  };

  const openImage = useCallback(
    (message: Message) => {
      if (!message.media_path && !message.local_uri) return;
      router.push({
        pathname: '/image-viewer',
        params: { bucket: 'chat-media', path: message.media_path ?? '', local: message.local_uri ?? '' },
      });
    },
    [router],
  );

  const confirmDelete = (message: Message) => {
    afterSheetClose(() =>
      confirmAction({
        title: t('chat.deleteForEveryone'),
        message: t('chat.deleteConfirm'),
        cancelLabel: t('common.cancel'),
        confirmLabel: t('common.delete'),
        destructive: true,
        onConfirm: () => void actions.remove(message),
      }),
    );
  };

  if (!conversationId) return <EmptyState title={t('chat.notFound')} />;
  if (conversation.isPending) return <LoadingView />;
  if (conversation.isError && !info) return <ErrorView error={conversation.error} onRetry={() => void conversation.refetch()} />;
  if (!info) {
    return <EmptyState title={t('chat.notFound')} actionLabel={t('common.close')} onAction={() => router.back()} />;
  }

  const title = conversationTitle(info, t('common.deletedAccount'));

  return (
    <KeyboardAvoidingView style={[styles.root, { backgroundColor: colors.chatBackground }]} behavior="padding">
      <ChatHeader
        title={title}
        subtitle={subtitle.text}
        subtitleHighlight={subtitle.highlight}
        avatarPath={isGroup ? info.avatar_path : info.other_avatar_path}
        avatarId={isGroup ? info.conversation_id : info.other_user_id}
        isGroup={isGroup}
        online={!isGroup && isOnline(lastSeen.data)}
        onPressInfo={openInfo}
      />
      <OfflineBanner />
      <View style={styles.body}>
        <IznikPattern opacity={0.05} />
        {messagesQuery.isPending ? (
          <LoadingView />
        ) : messagesQuery.isError && messages.length === 0 ? (
          <ErrorView error={messagesQuery.error} onRetry={() => void messagesQuery.refetch()} />
        ) : (
          <MessageList
            messages={messages}
            members={members.byId}
            myId={userId}
            isGroup={isGroup}
            readUntil={readUntil}
            hasMore={!!messagesQuery.hasNextPage}
            loadingMore={messagesQuery.isFetchingNextPage}
            onLoadMore={() => void messagesQuery.fetchNextPage()}
            nameOf={nameOf}
            lookupName={lookupName}
            onLongPress={openActions}
            onOpenImage={openImage}
            onRetry={retry}
            onToggleReaction={(message, emoji) => void actions.react(message, emoji)}
            onPressAvatar={(memberId) => router.push(`/member/${memberId}`)}
          />
        )}
      </View>
      {isGroup ? <TypingIndicator users={typing} /> : null}
      <Composer
        ref={composerRef}
        replyTo={replyTo}
        editing={editing}
        replyName={replyTo ? nameOf(replyTo.sender_id) : ''}
        disabled={!canWrite}
        disabledReason={blockedByMe ? t('members.blocked') : channelLocked ? t('community.adminsOnly') : undefined}
        onSend={handleSend}
        // Webbläsarens filväljare erbjuder både kamera och bildbibliotek själv.
        onAttach={() => (Platform.OS === 'web' ? void attach('library') : setAttachOpen(true))}
        onTyping={sendTyping}
        onCancelReply={() => setReplyTo(null)}
        onCancelEdit={() => setEditing(null)}
      />

      <MessageActionsSheet
        message={selected?.message ?? null}
        openedAt={selected?.openedAt ?? 0}
        myId={userId}
        canModerate={canModerate}
        canWrite={canWrite}
        onClose={() => setSelected(null)}
        onReact={(message, emoji) => void actions.react(message, emoji)}
        onReply={(message) => {
          setEditing(null);
          setReplyTo(message);
          composerRef.current?.focus();
        }}
        onCopy={(message) => {
          void Clipboard.setStringAsync(message.body);
          toast.show(t('common.copied'), 'success');
        }}
        onEdit={(message) => {
          setReplyTo(null);
          setEditing(message);
          composerRef.current?.setText(message.body);
          composerRef.current?.focus();
        }}
        onDelete={confirmDelete}
        onReport={(message) => router.push({ pathname: '/report', params: { type: 'message', id: message.id } })}
      />

      <Sheet visible={attachOpen} onClose={() => setAttachOpen(false)}>
        <SheetAction icon="camera-outline" label={t('chat.camera')} onPress={() => void attach('camera')} />
        <SheetAction icon="images-outline" label={t('chat.library')} onPress={() => void attach('library')} />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  body: {
    flex: 1,
  },
});
