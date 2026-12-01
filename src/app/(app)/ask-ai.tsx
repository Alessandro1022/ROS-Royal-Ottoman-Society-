import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AiError, askAi, clearAiHistory, type AiErrorCode } from '@/api/ai';
import { OttomanBackdrop } from '@/components/ottoman/OttomanBackdrop';
import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/IconButton';
import { RichText } from '@/components/ui/RichText';
import { SetupNotice } from '@/components/ui/SetupNotice';
import { useAiHistory } from '@/hooks/useAi';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import type { TranslationKey } from '@/i18n';
import { confirmAction } from '@/lib/dialogs';
import { errorKey, isMissingBackend } from '@/lib/errors';
import { queryClient, queryKeys } from '@/lib/queryClient';
import { enterToSubmit, useAutoGrow, WEB_SINGLE_ROW } from '@/lib/web';
import { useAuth, useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { fontAssets, layout, radius, spacing } from '@/theme';
import type { AiMessage } from '@/types/models';

const MAX_QUESTION = 1000;
const SUGGESTIONS: TranslationKey[] = ['ai.suggest1', 'ai.suggest2', 'ai.suggest3', 'ai.suggest4'];

type Item = { key: string; kind: 'user' | 'assistant' | 'thinking'; content: string };
type Problem = { code: AiErrorCode; limit: number | null };

/** Ask AI: frågor om osmansk historia och kultur, på valfritt språk. */
export default function AskAiScreen() {
  const params = useLocalSearchParams<{ q?: string }>();
  const { t } = useI18n();
  const { colors } = useTheme();
  const { isStaff } = useAuth();
  const { userId } = useMe();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const keyboardVisible = useKeyboardVisible();
  const history = useAiHistory();
  const [text, setText] = useState(typeof params.q === 'string' ? params.q : '');
  const [pending, setPending] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const listRef = useRef<FlatList<Item>>(null);
  const inputRef = useRef<TextInputInstance>(null);
  useAutoGrow(inputRef, text, 140);

  const setupNeeded = history.isError && isMissingBackend(history.error);
  const messages = useMemo(() => history.data ?? [], [history.data]);
  const items = useMemo<Item[]>(() => {
    const list: Item[] = messages.map((m) => ({ key: m.id, kind: m.role, content: m.content }));
    if (pending) {
      list.push({ key: 'pending', kind: 'user', content: pending });
      list.push({ key: 'thinking', kind: 'thinking', content: '' });
    }
    return list;
  }, [messages, pending]);

  const send = useCallback(
    async (raw?: string) => {
      const question = (raw ?? text).trim().slice(0, MAX_QUESTION);
      if (!question || pending) return;
      setText('');
      setPending(question);
      setProblem(null);
      try {
        const result = await askAi(question);
        const now = Date.now();
        queryClient.setQueryData<AiMessage[]>(queryKeys.aiHistory, (old) => [
          ...(old ?? []),
          { id: `local-q-${now}`, role: 'user', content: question, created_at: new Date(now).toISOString() },
          { id: `local-a-${now}`, role: 'assistant', content: result.answer, created_at: new Date(now + 1).toISOString() },
        ]);
        setRemaining(result.remaining);
      } catch (error) {
        // Frågan ligger kvar i fältet så att man kan försöka igen.
        setText(question);
        if (error instanceof AiError) {
          if (error.code === 'ai_failed' || error.code === 'invalid_input') toast.show(t('ai.failed'), 'error');
          else if (error.code === 'banned') toast.show(t('errors.banned'), 'error');
          else setProblem({ code: error.code, limit: error.limit });
        } else {
          toast.show(t(errorKey(error)), 'error');
        }
      } finally {
        setPending(null);
      }
    },
    [pending, t, text, toast],
  );

  const clear = () =>
    confirmAction({
      title: t('ai.clearConfirm'),
      cancelLabel: t('common.cancel'),
      confirmLabel: t('ai.clear'),
      destructive: true,
      onConfirm: async () => {
        try {
          await clearAiHistory(userId);
          queryClient.setQueryData<AiMessage[]>(queryKeys.aiHistory, []);
        } catch (error) {
          toast.show(t(errorKey(error)), 'error');
        }
      },
    });

  const renderItem = ({ item }: { item: Item }) => {
    if (item.kind === 'user') {
      return (
        <View style={[styles.bubble, styles.mine, { backgroundColor: colors.bubbleMine }]}>
          <AppText style={styles.bubbleText} color={colors.bubbleMineText} selectable>
            {item.content}
          </AppText>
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

  const intro = (
    <View style={styles.intro}>
      <View style={[styles.introIcon, { backgroundColor: colors.goldSoft }]}>
        <Ionicons name="sparkles" size={30} color={colors.gold} />
      </View>
      <AppText variant="title" align="center">
        {t('ai.title')}
      </AppText>
      <AppText variant="body" tone="muted" align="center">
        {t('ai.intro')}
      </AppText>
      {setupNeeded ? null : (
        <View style={styles.suggestions}>
          {SUGGESTIONS.map((key) => (
            <Pressable
              key={key}
              onPress={() => void send(t(key))}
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
      : problem
        ? `${t('ai.notConfigured')}${isStaff ? `\n\n${t('ai.notConfiguredStaff')}` : ''}`
        : null;

  const canSend = text.trim().length > 0 && !pending && !setupNeeded;

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <Stack.Screen
        options={{
          title: t('ai.title'),
          headerRight: messages.length > 0 ? () => <IconButton name="trash-outline" label={t('ai.clear')} onPress={clear} /> : undefined,
        }}
      />
      <OttomanBackdrop />

      <FlatList
        ref={listRef}
        data={items}
        keyExtractor={(item) => item.key}
        renderItem={renderItem}
        ListHeaderComponent={items.length === 0 ? intro : undefined}
        ListFooterComponent={setupNeeded ? <SetupNotice /> : undefined}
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
        <View style={styles.inputRow}>
          <TextInput
            ref={inputRef}
            value={text}
            onChangeText={setText}
            rows={WEB_SINGLE_ROW}
            placeholder={t('ai.placeholder')}
            placeholderTextColor={colors.placeholder}
            selectionColor={colors.primary}
            multiline
            maxLength={MAX_QUESTION}
            editable={!setupNeeded}
            onKeyPress={enterToSubmit(() => void send())}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
            accessibilityLabel={t('ai.placeholder')}
          />
          <Pressable
            onPress={() => void send()}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel={t('chat.send')}
            style={[styles.send, { backgroundColor: canSend ? colors.primary : colors.surfaceAlt }]}
          >
            <Ionicons name="arrow-up" size={20} color={canSend ? colors.onPrimary : colors.textSubtle} />
          </Pressable>
        </View>
        <AppText variant="caption" tone="subtle" align="center" style={styles.note}>
          {remaining !== null ? `${t('ai.remaining', { count: remaining })} · ` : ''}
          {t('ai.disclaimer')}
        </AppText>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  list: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    padding: spacing.lg,
    gap: spacing.md,
    flexGrow: 1,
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
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  inputRow: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: 10,
    maxHeight: 140,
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
