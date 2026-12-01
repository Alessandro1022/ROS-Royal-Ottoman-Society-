import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AI_MAX_TEXT, AiError, askAi, type AiErrorCode } from '@/api/ai';
import { AiImage } from '@/components/ai/AiImage';
import { AI_SUGGESTIONS } from '@/components/ai/suggestions';
import { OttomanBackdrop } from '@/components/ottoman/OttomanBackdrop';
import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/IconButton';
import { RichText } from '@/components/ui/RichText';
import { SetupNotice } from '@/components/ui/SetupNotice';
import { Sheet, SheetAction } from '@/components/ui/Sheet';
import { useAiConversations, useAiMessages, useDeleteAiConversation } from '@/hooks/useAi';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { clearAiDraftImage, peekAiDraftImage } from '@/lib/aiDraft';
import { confirmAction } from '@/lib/dialogs';
import { AppError, errorKey, isMissingBackend } from '@/lib/errors';
import { pickImage, prepareImage, removeFiles, uploadImage, type ImageSource, type PreparedImage } from '@/lib/media';
import { queryClient, queryKeys } from '@/lib/queryClient';
import { BUCKETS } from '@/lib/supabase';
import { afterSheetClose } from '@/lib/ui';
import { enterToSubmit, useAutoGrow, WEB_SINGLE_ROW } from '@/lib/web';
import { useAuth, useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { fontAssets, layout, radius, spacing } from '@/theme';
import type { AiMessage } from '@/types/models';

/** Bilder skalas ner så att AI:n får en lagom stor bild (och uppladdningen går fort). */
const IMAGE_MAX_SIDE = 1568;
/** Räknaren visas när texten blir lång. */
const COUNTER_FROM = 1000;

type Item =
  | { key: string; kind: 'user'; content: string; imagePath: string | null; localUri: string | null }
  | { key: string; kind: 'assistant'; content: string }
  | { key: string; kind: 'thinking' };
type Problem = { code: AiErrorCode | 'outdated'; limit: number | null };
type Pending = { question: string; imageUri: string | null };

/**
 * En chatt med AI:n. id är chattens id, eller "new" för en ny chatt.
 * Parametrar: q (förifylld fråga), send=1 (skicka q direkt), review=text|image.
 */
export default function AiChatScreen() {
  const params = useLocalSearchParams<{ id: string; q?: string; send?: string; review?: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const { isStaff } = useAuth();
  const { userId } = useMe();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const keyboardVisible = useKeyboardVisible();

  // Det som skickas direkt när chatten öppnas (ett förslag från AI-fliken).
  const [autoQuestion] = useState(() => (params.send === '1' && typeof params.q === 'string' ? params.q.trim() : ''));
  // Bilden som valdes i AI-fliken ("Granska en bild").
  const [draftImageUri] = useState(() => (params.review === 'image' ? peekAiDraftImage() : null));

  const [conversationId, setConversationId] = useState<string | null>(params.id && params.id !== 'new' ? params.id : null);
  const [title, setTitle] = useState('');
  const [text, setText] = useState(() => {
    if (autoQuestion) return '';
    if (typeof params.q === 'string') return params.q;
    return params.review === 'text' ? t('ai.textPrompt') : '';
  });
  const [image, setImage] = useState<PreparedImage | null>(null);
  const [preparing, setPreparing] = useState(!!draftImageUri);
  const [attachOpen, setAttachOpen] = useState(false);
  const [pending, setPending] = useState<Pending | null>(autoQuestion ? { question: autoQuestion, imageUri: null } : null);
  // Svar från en äldre version av ask-ai, som inte sparar chattar.
  const [unsaved, setUnsaved] = useState<AiMessage[]>([]);
  // Bilder man skickat i den här stunden visas från telefonen, inte från servern.
  const [localUris, setLocalUris] = useState<Record<string, string>>({});
  const [remaining, setRemaining] = useState<number | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const listRef = useRef<FlatList<Item>>(null);
  const inputRef = useRef<TextInputInstance>(null);
  const started = useRef(false);
  useAutoGrow(inputRef, text, 180);

  const messages = useAiMessages(conversationId);
  const conversations = useAiConversations();
  const remove = useDeleteAiConversation();
  const listed = conversations.data?.find((c) => c.id === conversationId);
  const knownTitle = title || listed?.title || '';
  const headerTitle = knownTitle || (conversationId ? (listed?.has_image ? t('ai.imageTitle') : t('ai.title')) : t('ai.newChat'));
  const setupNeeded = (messages.isError && isMissingBackend(messages.error)) || problem?.code === 'setup_needed';

  const items = useMemo<Item[]>(() => {
    const list: Item[] = [...(messages.data ?? []), ...unsaved].map((m) =>
      m.role === 'user'
        ? { key: m.id, kind: 'user', content: m.content, imagePath: m.image_path, localUri: m.image_path ? (localUris[m.image_path] ?? null) : null }
        : { key: m.id, kind: 'assistant', content: m.content },
    );
    if (pending) {
      list.push({ key: 'pending', kind: 'user', content: pending.question, imagePath: null, localUri: pending.imageUri });
      list.push({ key: 'thinking', kind: 'thinking' });
    }
    return list;
  }, [localUris, messages.data, pending, unsaved]);

  /** Laddar upp bilden, frågar AI:n och lägger in svaret. Anropas när "pending" redan visas. */
  const ask = useCallback(
    async (question: string, picked: PreparedImage | null) => {
      let imagePath: string | null = null;
      try {
        if (picked) imagePath = await uploadImage(BUCKETS.aiMedia, userId, picked.uri);
        const result = await askAi({ question, conversationId, imagePath, language: locale.split('-')[0] });
        const now = Date.now();
        const added: AiMessage[] = [
          { id: `local-q-${now}`, role: 'user', content: question, image_path: imagePath, created_at: new Date(now).toISOString() },
          { id: `local-a-${now}`, role: 'assistant', content: result.answer, image_path: null, created_at: new Date(now + 1).toISOString() },
        ];
        if (imagePath && picked) {
          const path = imagePath;
          setLocalUris((old) => ({ ...old, [path]: picked.uri }));
        }
        setRemaining(result.remaining);
        if (result.conversationId) {
          const id = result.conversationId;
          queryClient.setQueryData<AiMessage[]>(queryKeys.aiMessages(id), (old) => [...(old ?? []), ...added]);
          if (id !== conversationId) {
            setConversationId(id);
            setTitle(result.title);
            router.setParams({ id });
          }
          void queryClient.invalidateQueries({ queryKey: queryKeys.aiConversations });
        } else {
          setUnsaved((old) => [...old, ...added]);
          if (isStaff) setProblem({ code: 'outdated', limit: null });
        }
      } catch (error) {
        if (imagePath) void removeFiles(BUCKETS.aiMedia, [imagePath]).catch(() => undefined);
        // Texten och bilden läggs tillbaka så att man kan försöka igen.
        setText(question);
        setImage(picked);
        if (error instanceof AiError) {
          if (error.code === 'ai_failed' || error.code === 'invalid_input' || error.code === 'not_found') toast.show(t('ai.failed'), 'error');
          else if (error.code === 'banned') toast.show(t('errors.banned'), 'error');
          else if (error.code === 'unavailable') toast.show(t('errors.network'), 'error');
          else setProblem({ code: error.code, limit: error.limit });
        } else {
          toast.show(t(errorKey(error)), 'error');
        }
      } finally {
        setPending(null);
      }
    },
    [conversationId, isStaff, locale, router, t, toast, userId],
  );

  const send = (override?: string) => {
    const question = (override ?? text).trim().slice(0, AI_MAX_TEXT);
    const picked = override === undefined ? image : null;
    if ((!question && !picked) || pending || preparing || setupNeeded) return;
    if (override === undefined) {
      setText('');
      setImage(null);
    }
    setProblem(null);
    setPending({ question, imageUri: picked?.uri ?? null });
    void ask(question, picked);
  };

  // Det som AI-fliken skickade med: ett förslag att fråga direkt, eller en bild att granska.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // Frågan visas redan som "skickas" (startläget); svaret hämtas när skärmen öppnats.
    if (autoQuestion) void Promise.resolve().then(() => ask(autoQuestion, null));
    if (draftImageUri) {
      clearAiDraftImage();
      prepareImage(draftImageUri, IMAGE_MAX_SIDE, 0.8)
        .then(setImage)
        .catch(() => toast.show(t('ai.imageFailed'), 'error'))
        .finally(() => setPreparing(false));
    }
  }, [ask, autoQuestion, draftImageUri, t, toast]);

  const attach = async (source: ImageSource) => {
    try {
      const asset = await pickImage(source);
      if (!asset) return;
      setPreparing(true);
      setImage(await prepareImage(asset.uri, IMAGE_MAX_SIDE, 0.8));
    } catch (error) {
      toast.show(t(error instanceof AppError ? error.key : 'ai.imageFailed'), 'error');
    } finally {
      setPreparing(false);
    }
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/ai'));

  const confirmDelete = () => {
    const id = conversationId;
    if (!id) return;
    confirmAction({
      title: t('ai.deleteChatConfirm'),
      cancelLabel: t('common.cancel'),
      confirmLabel: t('common.delete'),
      destructive: true,
      onConfirm: () =>
        remove.mutate(id, {
          onSuccess: () => {
            toast.show(t('ai.chatDeleted'), 'success');
            goBack();
          },
          onError: (error) => toast.show(t(errorKey(error)), 'error'),
        }),
    });
  };

  const openImage = (item: Extract<Item, { kind: 'user' }>) => {
    if (item.imagePath) router.push({ pathname: '/image-viewer', params: { bucket: BUCKETS.aiMedia, path: item.imagePath } });
    else if (item.localUri) router.push({ pathname: '/image-viewer', params: { local: item.localUri } });
  };

  const renderItem = ({ item }: { item: Item }) => {
    if (item.kind === 'user') {
      return (
        <View style={[styles.bubble, styles.mine, { backgroundColor: colors.bubbleMine }]}>
          {item.imagePath || item.localUri ? <AiImage path={item.imagePath} localUri={item.localUri} onOpen={() => openImage(item)} /> : null}
          {item.content ? (
            <AppText style={styles.bubbleText} color={colors.bubbleMineText} selectable>
              {item.content}
            </AppText>
          ) : null}
        </View>
      );
    }
    return (
      <View style={[styles.bubble, styles.theirs, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.aiLabel}>
          <Ionicons name="sparkles" size={13} color={colors.gold} />
          <AppText variant="captionStrong" color={colors.gold}>
            {t('ai.name')}
          </AppText>
        </View>
        {item.kind === 'thinking' ? (
          <View style={styles.thinking} accessibilityLiveRegion="polite">
            <ActivityIndicator size="small" color={colors.gold} />
            <AppText variant="body" tone="muted">
              {t('ai.thinking')}
            </AppText>
          </View>
        ) : (
          <RichText source={item.content} size="chat" />
        )}
      </View>
    );
  };

  const showIntro = items.length === 0 && !conversationId;
  const intro = (
    <View style={styles.intro}>
      <View style={[styles.introIcon, { backgroundColor: colors.goldSoft }]}>
        <Ionicons name={params.review === 'image' ? 'image' : params.review === 'text' ? 'document-text' : 'sparkles'} size={30} color={colors.gold} />
      </View>
      <AppText variant="title" align="center">
        {params.review === 'image' ? t('ai.reviewImage') : params.review === 'text' ? t('ai.reviewText') : t('ai.title')}
      </AppText>
      <AppText variant="body" tone="muted" align="center">
        {params.review === 'image' ? t('ai.reviewImageIntro') : params.review === 'text' ? t('ai.reviewTextIntro') : t('ai.intro')}
      </AppText>
      {params.review || setupNeeded ? null : (
        <View style={styles.suggestions}>
          {AI_SUGGESTIONS.map((key) => (
            <Pressable
              key={key}
              onPress={() => send(t(key))}
              accessibilityRole="button"
              style={({ pressed }) => [styles.suggestion, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}
            >
              <AppText variant="body" style={styles.suggestionText}>
                {t(key)}
              </AppText>
              <Ionicons name="arrow-up-circle" size={22} color={colors.primary} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );

  const problemText =
    problem?.code === 'ai_limit'
      ? t('ai.limitReached', { limit: problem.limit ?? 20 })
      : problem?.code === 'outdated'
        ? t('ai.outdatedStaff')
        : problem && problem.code !== 'setup_needed'
          ? `${t('ai.notConfigured')}${isStaff ? `\n\n${t('ai.notConfiguredStaff')}` : ''}`
          : null;

  const canSend = (text.trim().length > 0 || !!image) && !pending && !preparing && !setupNeeded;
  const counter =
    text.length >= COUNTER_FROM
      ? `${new Intl.NumberFormat(locale).format(text.length)} / ${new Intl.NumberFormat(locale).format(AI_MAX_TEXT)}`
      : null;
  const note = [counter, remaining !== null ? t('ai.remaining', { count: remaining }) : null, t('ai.disclaimer')].filter(Boolean).join(' · ');

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <Stack.Screen
        options={{
          title: headerTitle,
          headerRight: conversationId
            ? () => (
                <View style={styles.headerActions}>
                  <IconButton
                    name="create-outline"
                    label={t('ai.newChat')}
                    onPress={() => router.replace({ pathname: '/ai/[id]', params: { id: 'new' } })}
                  />
                  <IconButton name="trash-outline" label={t('ai.deleteChat')} onPress={confirmDelete} />
                </View>
              )
            : undefined,
        }}
      />
      <OttomanBackdrop />

      <FlatList
        ref={listRef}
        data={items}
        keyExtractor={(item) => item.key}
        renderItem={renderItem}
        ListHeaderComponent={showIntro ? intro : undefined}
        ListFooterComponent={
          setupNeeded ? (
            <SetupNotice />
          ) : messages.isPending && conversationId ? (
            <ActivityIndicator color={colors.primary} style={styles.loader} />
          ) : undefined
        }
        onContentSizeChange={() => {
          if (items.length > 0) listRef.current?.scrollToEnd({ animated: true });
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={styles.list}
      />

      {problemText ? (
        <View style={[styles.problem, { backgroundColor: colors.goldSoft }]}>
          <Ionicons name={problem?.code === 'ai_limit' ? 'time-outline' : 'information-circle-outline'} size={20} color={colors.gold} />
          <AppText variant="caption" style={styles.problemText}>
            {problemText}
          </AppText>
        </View>
      ) : null}

      <View
        style={[
          styles.inputBar,
          { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: keyboardVisible ? spacing.sm : Math.max(insets.bottom, spacing.sm) },
        ]}
      >
        {image || preparing ? (
          <View style={[styles.attachment, { backgroundColor: colors.surfaceAlt }]}>
            {image ? (
              <Image source={{ uri: image.uri }} style={styles.attachmentImage} contentFit="cover" accessibilityIgnoresInvertColors />
            ) : (
              <View style={[styles.attachmentImage, styles.center]}>
                <ActivityIndicator color={colors.textSubtle} />
              </View>
            )}
            <AppText variant="caption" tone="muted" style={styles.attachmentText} numberOfLines={2}>
              {t('ai.imageAttached')}
            </AppText>
            <IconButton name="close-circle" label={t('ai.removeImage')} color={colors.textMuted} onPress={() => setImage(null)} disabled={preparing} />
          </View>
        ) : null}
        <View style={styles.inputRow}>
          <IconButton
            name="image-outline"
            label={t('ai.attachImage')}
            onPress={() => (Platform.OS === 'web' ? void attach('library') : setAttachOpen(true))}
            disabled={!!pending || preparing || setupNeeded}
            size={24}
          />
          <TextInput
            ref={inputRef}
            value={text}
            onChangeText={setText}
            rows={WEB_SINGLE_ROW}
            placeholder={image ? t('ai.placeholderImage') : t('ai.placeholder')}
            placeholderTextColor={colors.placeholder}
            selectionColor={colors.primary}
            multiline
            maxLength={AI_MAX_TEXT}
            editable={!setupNeeded}
            autoFocus={params.review === 'text'}
            onKeyPress={enterToSubmit(() => send())}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
            accessibilityLabel={t('ai.placeholder')}
          />
          <Pressable
            onPress={() => send()}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel={t('chat.send')}
            style={[styles.send, { backgroundColor: canSend ? colors.primary : colors.surfaceAlt }]}
          >
            <Ionicons name="arrow-up" size={20} color={canSend ? colors.onPrimary : colors.textSubtle} />
          </Pressable>
        </View>
        <AppText variant="caption" tone="subtle" align="center" style={styles.note}>
          {note}
        </AppText>
      </View>

      <Sheet visible={attachOpen} onClose={() => setAttachOpen(false)}>
        <SheetAction
          icon="camera-outline"
          label={t('chat.camera')}
          onPress={() => {
            setAttachOpen(false);
            afterSheetClose(() => void attach('camera'));
          }}
        />
        <SheetAction
          icon="images-outline"
          label={t('chat.library')}
          onPress={() => {
            setAttachOpen(false);
            afterSheetClose(() => void attach('library'));
          }}
        />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  list: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    padding: spacing.lg,
    gap: spacing.md,
    flexGrow: 1,
  },
  loader: {
    marginVertical: spacing.xl,
  },
  intro: {
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.xl,
  },
  introIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestions: {
    alignSelf: 'stretch',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  suggestionText: {
    flex: 1,
  },
  bubble: {
    maxWidth: '88%',
    borderRadius: 18,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md + 2,
    gap: spacing.sm,
  },
  mine: {
    alignSelf: 'flex-end',
    borderBottomRightRadius: 6,
  },
  theirs: {
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
  },
  bubbleText: {
    fontFamily: fontAssets.body,
    fontSize: 16,
    lineHeight: 22,
  },
  aiLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  thinking: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  problem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  problemText: {
    flex: 1,
  },
  inputBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
  },
  attachment: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  attachmentImage: {
    width: 52,
    height: 52,
    borderRadius: radius.sm,
  },
  attachmentText: {
    flex: 1,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputRow: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: 10,
    maxHeight: 180,
    fontFamily: fontAssets.body,
    fontSize: 16,
  },
  send: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    paddingBottom: 2,
  },
});
