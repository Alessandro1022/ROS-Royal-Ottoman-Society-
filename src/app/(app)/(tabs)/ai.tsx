import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { AiConversationRow } from '@/components/ai/AiConversationRow';
import { AI_SUGGESTIONS } from '@/components/ai/suggestions';
import { AppText } from '@/components/ui/AppText';
import { SetupNotice } from '@/components/ui/SetupNotice';
import { Sheet, SheetAction } from '@/components/ui/Sheet';
import { ErrorView } from '@/components/ui/States';
import { TabScreen } from '@/components/ui/TabScreen';
import { useAiConversations, useDeleteAiConversation } from '@/hooks/useAi';
import { setAiDraftImage } from '@/lib/aiDraft';
import { confirmAction } from '@/lib/dialogs';
import { AppError, errorKey, isMissingBackend } from '@/lib/errors';
import { pickImage, type ImageSource } from '@/lib/media';
import { afterSheetClose } from '@/lib/ui';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { radius, spacing } from '@/theme';
import type { AiConversation } from '@/types/models';

type Row = { key: string; conversation: AiConversation; first: boolean; last: boolean };

/** AI-fliken: ny chatt, granska en bild eller en text, och tidigare chattar. */
export default function AiTabScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const toast = useToast();
  const conversations = useAiConversations();
  const remove = useDeleteAiConversation();
  const [selected, setSelected] = useState<AiConversation | null>(null);
  const [imageSourceOpen, setImageSourceOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const setupNeeded = conversations.isError && isMissingBackend(conversations.error);
  const list = useMemo(() => conversations.data ?? [], [conversations.data]);
  const rows = useMemo<Row[]>(
    () => list.map((conversation, index) => ({ key: conversation.id, conversation, first: index === 0, last: index === list.length - 1 })),
    [list],
  );

  const open = useCallback((conversation: AiConversation) => router.push({ pathname: '/ai/[id]', params: { id: conversation.id } }), [router]);

  const newChat = (params: { q?: string; send?: string; review?: string } = {}) =>
    router.push({ pathname: '/ai/[id]', params: { id: 'new', ...params } });

  // Bilden väljs direkt vid trycket och lämnas över till den nya chatten.
  const reviewImage = async (source: ImageSource) => {
    try {
      const asset = await pickImage(source);
      if (!asset) return;
      setAiDraftImage(asset.uri);
      newChat({ review: 'image' });
    } catch (error) {
      toast.show(t(error instanceof AppError ? error.key : errorKey(error)), 'error');
    }
  };

  const onReviewImage = () => (Platform.OS === 'web' ? void reviewImage('library') : setImageSourceOpen(true));

  const confirmDelete = (conversation: AiConversation) => {
    setSelected(null);
    afterSheetClose(() =>
      confirmAction({
        title: t('ai.deleteChatConfirm'),
        cancelLabel: t('common.cancel'),
        confirmLabel: t('common.delete'),
        destructive: true,
        onConfirm: () =>
          remove.mutate(conversation.id, {
            onSuccess: () => toast.show(t('ai.chatDeleted'), 'success'),
            onError: (error) => toast.show(t(errorKey(error)), 'error'),
          }),
      }),
    );
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await conversations.refetch();
    setRefreshing(false);
  };

  const header = (
    <View style={styles.header}>
      <Pressable
        onPress={() => newChat()}
        disabled={setupNeeded}
        accessibilityRole="button"
        accessibilityLabel={t('ai.newChat')}
        style={({ pressed }) => [styles.hero, { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1 }]}
      >
        <View style={styles.heroIcon}>
          <Ionicons name="sparkles" size={24} color={colors.primary} />
        </View>
        <View style={styles.heroText}>
          <AppText variant="subheading" color={colors.onPrimary}>
            {t('ai.newChat')}
          </AppText>
          <AppText variant="caption" color={colors.onPrimary} style={styles.heroBody}>
            {t('ai.heroBody')}
          </AppText>
        </View>
        <Ionicons name="add-circle" size={30} color={colors.onPrimary} />
      </Pressable>

      {setupNeeded ? (
        <SetupNotice />
      ) : (
        <>
          <View style={styles.actions}>
            <Pressable
              onPress={onReviewImage}
              accessibilityRole="button"
              accessibilityLabel={t('ai.reviewImage')}
              style={({ pressed }) => [styles.action, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.75 : 1 }]}
            >
              <View style={[styles.actionIcon, { backgroundColor: `${colors.iznik}1F` }]}>
                <Ionicons name="image" size={22} color={colors.iznik} />
              </View>
              <View style={styles.actionText}>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {t('ai.reviewImage')}
                </AppText>
                <AppText variant="caption" tone="muted" numberOfLines={2}>
                  {t('ai.reviewImageHint')}
                </AppText>
              </View>
            </Pressable>
            <Pressable
              onPress={() => newChat({ review: 'text' })}
              accessibilityRole="button"
              accessibilityLabel={t('ai.reviewText')}
              style={({ pressed }) => [styles.action, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.75 : 1 }]}
            >
              <View style={[styles.actionIcon, { backgroundColor: `${colors.turquoise}1F` }]}>
                <Ionicons name="document-text" size={22} color={colors.turquoise} />
              </View>
              <View style={styles.actionText}>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {t('ai.reviewText')}
                </AppText>
                <AppText variant="caption" tone="muted" numberOfLines={2}>
                  {t('ai.reviewTextHint')}
                </AppText>
              </View>
            </Pressable>
          </View>

          {conversations.isSuccess && list.length === 0 ? (
            <View style={styles.section}>
              <AppText variant="overline" tone="subtle" style={styles.sectionTitle}>
                {t('ai.tryAsking')}
              </AppText>
              <View style={styles.suggestions}>
                {AI_SUGGESTIONS.map((key) => (
                  <Pressable
                    key={key}
                    onPress={() => newChat({ q: t(key), send: '1' })}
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
              <AppText variant="caption" tone="muted" align="center" style={styles.savedNote}>
                {t('ai.savedNote')}
              </AppText>
            </View>
          ) : null}

          {list.length > 0 ? (
            <AppText variant="overline" tone="subtle" style={[styles.sectionTitle, styles.recentTitle]}>
              {t('ai.recent')}
            </AppText>
          ) : null}
        </>
      )}
    </View>
  );

  return (
    <TabScreen title={t('tabs.ai')}>
      <FlatList
        data={setupNeeded ? [] : rows}
        keyExtractor={(row) => row.key}
        renderItem={({ item }) => (
          <AiConversationRow conversation={item.conversation} first={item.first} last={item.last} onPress={open} onLongPress={setSelected} />
        )}
        ListHeaderComponent={header}
        ListFooterComponent={
          conversations.isPending ? (
            <ActivityIndicator color={colors.primary} style={styles.loader} />
          ) : conversations.isError && !setupNeeded && !conversations.data ? (
            <ErrorView error={conversations.error} onRetry={() => void conversations.refetch()} />
          ) : undefined
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
        contentContainerStyle={styles.content}
      />

      <Sheet visible={!!selected} onClose={() => setSelected(null)} title={selected ? selected.title || t('ai.imageTitle') : undefined}>
        {selected ? (
          <>
            <SheetAction
              icon="chatbubble-ellipses-outline"
              label={t('ai.openChat')}
              onPress={() => {
                const conversation = selected;
                setSelected(null);
                open(conversation);
              }}
            />
            <SheetAction icon="trash-outline" label={t('ai.deleteChat')} destructive onPress={() => confirmDelete(selected)} />
          </>
        ) : null}
      </Sheet>

      <Sheet visible={imageSourceOpen} onClose={() => setImageSourceOpen(false)}>
        <SheetAction
          icon="camera-outline"
          label={t('chat.camera')}
          onPress={() => {
            setImageSourceOpen(false);
            afterSheetClose(() => void reviewImage('camera'));
          }}
        />
        <SheetAction
          icon="images-outline"
          label={t('chat.library')}
          onPress={() => {
            setImageSourceOpen(false);
            afterSheetClose(() => void reviewImage('library'));
          }}
        />
      </Sheet>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    gap: spacing.md,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
  },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: {
    flex: 1,
    gap: 2,
  },
  heroBody: {
    opacity: 0.9,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  action: {
    flex: 1,
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    gap: 2,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    paddingHorizontal: spacing.xs,
  },
  recentTitle: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  suggestions: {
    gap: spacing.sm,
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
  savedNote: {
    paddingTop: spacing.sm,
  },
  loader: {
    marginVertical: spacing.xl,
  },
  content: {
    paddingBottom: spacing.xxxl,
  },
});
