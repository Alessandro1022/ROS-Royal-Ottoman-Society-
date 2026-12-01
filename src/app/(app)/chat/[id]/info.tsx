import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  clearChat,
  leaveConversation,
  removeGroupMember,
  setMemberRole,
  updateMembershipFlags,
} from '@/api/conversations';
import { conversationTitle } from '@/components/chat/ChatListItem';
import { MemberRow } from '@/components/members/MemberRow';
import { CommunitySettingsSection } from '@/components/community/CommunitySettingsSection';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { RoleBadge } from '@/components/ui/Badge';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Section } from '@/components/ui/Section';
import { Sheet, SheetAction } from '@/components/ui/Sheet';
import { ErrorView, LoadingView } from '@/components/ui/States';
import { useBlocks } from '@/hooks/useBlocks';
import { useConversation, useMembers } from '@/hooks/useConversation';
import { confirmAction } from '@/lib/dialogs';
import { errorKey } from '@/lib/errors';
import { patchInboxItem } from '@/lib/messageCache';
import { queryKeys } from '@/lib/queryClient';
import { useAuth, useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';
import { spacing } from '@/theme';
import type { ConversationMember, MemberCard } from '@/types/models';
import { MUTE_FOREVER_ISO, MUTE_OPTIONS } from '@/utils/constants';
import { formatDate, formatMemberCount, formatTime } from '@/utils/format';
import { isFuture } from '@/utils/dates';
import { afterSheetClose } from '@/lib/ui';

export default function ConversationInfoScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { userId } = useMe();
  const { isStaff } = useAuth();
  const { t, locale } = useI18n();
  const toast = useToast();
  const conversation = useConversation(id);
  const members = useMembers(id);
  const { blockedIds, block, unblock } = useBlocks(userId);
  const [muteOpen, setMuteOpen] = useState(false);
  const [memberMenu, setMemberMenu] = useState<ConversationMember | null>(null);

  const info = conversation.data;
  if (conversation.isPending) return <LoadingView />;
  if (!info) return <ErrorView error={conversation.error} onRetry={() => void conversation.refetch()} />;

  const isGroup = info.kind === 'group';
  const amAdmin = isGroup && info.my_role === 'admin';
  const title = conversationTitle(info, t('common.deletedAccount'));
  const mutedUntil = isFuture(info.muted_until) ? info.muted_until : null;
  const otherBlocked = !!info.other_user_id && blockedIds.has(info.other_user_id);

  const fail = (error: unknown) => toast.show(t(errorKey(error)), 'error');

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.conversation(id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.members(id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.inbox }),
    ]);
  };

  const setMute = async (until: string | null) => {
    setMuteOpen(false);
    patchInboxItem(queryClient, id, { muted_until: until });
    try {
      await updateMembershipFlags(id, userId, { muted_until: until });
    } catch (error) {
      fail(error);
    } finally {
      void refresh();
    }
  };

  const confirm = (titleText: string, message: string | undefined, action: () => Promise<void>, destructiveLabel: string) =>
    confirmAction({
      title: titleText,
      message,
      cancelLabel: t('common.cancel'),
      confirmLabel: destructiveLabel,
      destructive: true,
      onConfirm: () => void action(),
    });

  const leave = () =>
    confirm(
      isGroup ? t('group.leave') : t('conversation.delete'),
      isGroup ? t('group.leaveConfirm') : t('conversation.deleteConfirm'),
      async () => {
        try {
          await leaveConversation(id);
          await queryClient.invalidateQueries({ queryKey: queryKeys.inbox });
          router.dismissTo('/chats');
        } catch (error) {
          fail(error);
        }
      },
      isGroup ? t('group.leave') : t('common.delete'),
    );

  const clear = () =>
    confirm(
      t('conversation.clear'),
      t('conversation.clearConfirm'),
      async () => {
        try {
          await clearChat(id);
          queryClient.removeQueries({ queryKey: queryKeys.messages(id) });
          await refresh();
          toast.show(t('common.done'), 'success');
        } catch (error) {
          fail(error);
        }
      },
      t('conversation.clear'),
    );

  const toggleBlock = () => {
    const otherId = info.other_user_id;
    if (!otherId) return;
    const name = info.other_display_name ?? '';
    confirm(
      otherBlocked ? t('common.unblock') : t('common.block'),
      otherBlocked ? t('members.unblockConfirm', { name }) : t('members.blockConfirm', { name }),
      async () => {
        try {
          if (otherBlocked) await unblock.mutateAsync(otherId);
          else await block.mutateAsync(otherId);
        } catch (error) {
          fail(error);
        }
      },
      otherBlocked ? t('common.unblock') : t('common.block'),
    );
  };

  const memberAction = async (action: () => Promise<void>) => {
    setMemberMenu(null);
    try {
      await action();
      await refresh();
    } catch (error) {
      fail(error);
    }
  };

  const muteLabel = mutedUntil
    ? mutedUntil >= '2900'
      ? t('conversation.mutedForever')
      : t('conversation.mutedUntil', { time: `${formatDate(mutedUntil, locale, false)} ${formatTime(mutedUntil, locale)}` })
    : undefined;

  const sortedMembers = [...(members.data ?? [])].sort((a, b) => {
    if (a.user_id === userId) return -1;
    if (b.user_id === userId) return 1;
    if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
    return (a.profile?.display_name ?? '').localeCompare(b.profile?.display_name ?? '');
  });

  return (
    <Screen scroll>
      <View style={styles.hero}>
        <Avatar
          path={isGroup ? info.avatar_path : info.other_avatar_path}
          name={title}
          id={isGroup ? info.conversation_id : info.other_user_id}
          group={isGroup}
          size={110}
          ring
        />
        <AppText variant="title" align="center">
          {title}
        </AppText>
        {isGroup ? (
          <AppText variant="label" tone="muted">
            {formatMemberCount(info.member_count, locale, t)}
          </AppText>
        ) : info.other_username ? (
          <AppText variant="label" tone="muted">
            @{info.other_username}
          </AppText>
        ) : null}
        {isGroup && info.description ? (
          <AppText variant="body" align="center" tone="muted" style={styles.description}>
            {info.description}
          </AppText>
        ) : null}
      </View>

      <Section>
        {!isGroup && info.other_user_id ? (
          <ListRow icon="person-outline" title={t('conversation.viewProfile')} onPress={() => router.push(`/member/${info.other_user_id}`)} />
        ) : null}
        {amAdmin ? <ListRow icon="create-outline" title={t('group.edit')} onPress={() => router.push(`/edit-group/${id}`)} /> : null}
        <ListRow
          icon={mutedUntil ? 'notifications-off-outline' : 'notifications-outline'}
          title={mutedUntil ? t('conversation.unmute') : t('conversation.mute')}
          subtitle={muteLabel}
          onPress={() => (mutedUntil ? void setMute(null) : setMuteOpen(true))}
          divider={false}
        />
      </Section>

      {isGroup && isStaff ? <CommunitySettingsSection conversationId={id} /> : null}

      {isGroup ? (
        <Section title={t('group.membersTitle', { count: new Intl.NumberFormat(locale).format(info.member_count) })}>
          {amAdmin ? (
            <ListRow icon="person-add-outline" title={t('group.addMembers')} onPress={() => router.push(`/add-members/${id}`)} />
          ) : null}
          {sortedMembers.map((member) =>
            member.profile ? (
              <MemberRow
                key={member.user_id}
                member={member.profile as MemberCard}
                subtitle={member.user_id === userId ? t('common.you') : `@${member.profile.username}`}
                badge={member.role === 'admin' ? <RoleBadge label={t('group.adminBadge')} /> : undefined}
                onPress={() =>
                  member.user_id === userId
                    ? undefined
                    : amAdmin
                      ? setMemberMenu(member)
                      : router.push(`/member/${member.user_id}`)
                }
              />
            ) : null,
          )}
        </Section>
      ) : null}

      <Section>
        <ListRow icon="trash-bin-outline" title={t('conversation.clear')} onPress={clear} />
        {!isGroup && info.other_user_id ? (
          <ListRow icon="hand-left-outline" title={otherBlocked ? t('common.unblock') : t('common.block')} onPress={toggleBlock} destructive={!otherBlocked} />
        ) : null}
        {!isGroup && info.other_user_id ? (
          <ListRow
            icon="flag-outline"
            title={t('common.report')}
            onPress={() => router.push({ pathname: '/report', params: { type: 'user', id: info.other_user_id ?? '' } })}
            destructive
          />
        ) : null}
        <ListRow
          icon={isGroup ? 'exit-outline' : 'trash-outline'}
          title={isGroup ? t('group.leave') : t('conversation.delete')}
          onPress={leave}
          destructive
          divider={false}
        />
      </Section>

      <AppText variant="caption" tone="subtle" align="center">
        {formatDate(info.created_at, locale)}
      </AppText>

      <Sheet visible={muteOpen} onClose={() => setMuteOpen(false)} title={t('conversation.mute')}>
        {MUTE_OPTIONS.map((option) => (
          <SheetAction
            key={option.key}
            icon="notifications-off-outline"
            label={t(option.key)}
            onPress={() => void setMute(option.ms === null ? MUTE_FOREVER_ISO : new Date(Date.now() + option.ms).toISOString())}
          />
        ))}
      </Sheet>

      <Sheet visible={!!memberMenu} onClose={() => setMemberMenu(null)} title={memberMenu?.profile?.display_name}>
        {memberMenu ? (
          <>
            <SheetAction
              icon="person-outline"
              label={t('conversation.viewProfile')}
              onPress={() => {
                const memberId = memberMenu.user_id;
                setMemberMenu(null);
                router.push(`/member/${memberId}`);
              }}
            />
            <SheetAction
              icon="shield-outline"
              label={memberMenu.role === 'admin' ? t('group.removeAdmin') : t('group.makeAdmin')}
              onPress={() =>
                void memberAction(() => setMemberRole(id, memberMenu.user_id, memberMenu.role === 'admin' ? 'member' : 'admin'))
              }
            />
            <SheetAction
              icon="person-remove-outline"
              label={t('group.removeMember')}
              destructive
              onPress={() => {
                const member = memberMenu;
                setMemberMenu(null);
                afterSheetClose(() =>
                  confirm(
                    t('group.removeMember'),
                    t('group.removeConfirm', { name: member.profile?.display_name ?? '' }),
                    () => memberAction(() => removeGroupMember(id, member.user_id)),
                    t('group.removeMember'),
                  ),
                );
              }}
            />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  description: {
    maxWidth: 420,
  },
  divider: {
    width: 180,
    marginTop: spacing.sm,
  },
});
