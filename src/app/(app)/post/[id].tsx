import { useQuery, useQueryClient } from '@tanstack/react-query';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addComment, deleteComment, fetchComments, fetchPost } from '@/api/feed';
import { CommentRow } from '@/components/feed/CommentRow';
import { PostCard } from '@/components/feed/PostCard';
import { OrnamentDivider } from '@/components/ottoman/OrnamentDivider';
import { AppText } from '@/components/ui/AppText';
import { Sheet, SheetAction } from '@/components/ui/Sheet';
import { EmptyState, LoadingView } from '@/components/ui/States';
import { usePostActions } from '@/hooks/useFeed';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { confirmAction } from '@/lib/dialogs';
import { errorKey } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { newId } from '@/lib/ids';
import { queryKeys } from '@/lib/queryClient';
import { enterToSubmit, useAutoGrow, WEB_SINGLE_ROW } from '@/lib/web';
import { useAuth, useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { fontAssets, spacing } from '@/theme';
import type { FeedPost, PostComment } from '@/types/models';
import { LIMITS } from '@/utils/validation';
import { afterSheetClose } from '@/lib/ui';

export default function PostScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { userId } = useMe();
  const { isStaff } = useAuth();
  const { t } = useI18n();
  const { colors } = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const keyboardVisible = useKeyboardVisible();
  const { toggleLike, remove, patchPost } = usePostActions();

  const [text, setText] = useState('');
  const inputRef = useRef<TextInputInstance>(null);
  useAutoGrow(inputRef, text, 120);
  const [sending, setSending] = useState(false);
  const [selectedComment, setSelectedComment] = useState<PostComment | null>(null);
  const [postMenu, setPostMenu] = useState(false);

  const post = useQuery({ queryKey: queryKeys.post(id), queryFn: () => fetchPost(id), enabled: !!id });
  const comments = useQuery({ queryKey: queryKeys.comments(id), queryFn: () => fetchComments(id), enabled: !!id });

  if (post.isPending) return <LoadingView />;
  const item = post.data;
  if (!item) return <EmptyState title={t('feed.notFound')} actionLabel={t('common.close')} onAction={() => router.back()} />;

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await addComment(newId(), id, body);
      setText('');
      haptics.success();
      patchPost(id, (p: FeedPost) => ({ ...p, comment_count: p.comment_count + 1 }));
      await queryClient.invalidateQueries({ queryKey: queryKeys.comments(id) });
    } catch (error) {
      toast.show(t(errorKey(error)), 'error');
    } finally {
      setSending(false);
    }
  };

  const removeComment = (comment: PostComment) => {
    setSelectedComment(null);
    afterSheetClose(() =>
      confirmAction({
        title: t('feed.deleteCommentConfirm'),
        cancelLabel: t('common.cancel'),
        confirmLabel: t('common.delete'),
        destructive: true,
        onConfirm: async () => {
          try {
            await deleteComment(comment.id);
            patchPost(id, (p: FeedPost) => ({ ...p, comment_count: Math.max(0, p.comment_count - 1) }));
            await queryClient.invalidateQueries({ queryKey: queryKeys.comments(id) });
          } catch (error) {
            toast.show(t(errorKey(error)), 'error');
          }
        },
      }),
    );
  };

  const removePost = () => {
    setPostMenu(false);
    afterSheetClose(() =>
      confirmAction({
        title: t('feed.deletePostConfirm'),
        cancelLabel: t('common.cancel'),
        confirmLabel: t('common.delete'),
        destructive: true,
        onConfirm: async () => {
          if (await remove(item)) router.back();
        },
      }),
    );
  };

  const canDeleteComment = (comment: PostComment) => comment.author_id === userId || item.author_id === userId || isStaff;

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <FlatList
        data={comments.data ?? []}
        keyExtractor={(c) => c.id}
        renderItem={({ item: comment }) => (
          <CommentRow comment={comment} onLongPress={setSelectedComment} onPressAuthor={(authorId) => router.push(`/member/${authorId}`)} />
        )}
        ListHeaderComponent={
          <View style={styles.header}>
            <PostCard
              post={item}
              expanded
              onLike={toggleLike}
              onMore={() => setPostMenu(true)}
              onPressAuthor={(authorId) => router.push(`/member/${authorId}`)}
              onOpenImage={(p) => router.push({ pathname: '/image-viewer', params: { bucket: 'post-media', path: p.image_path ?? '' } })}
            />
            <OrnamentDivider style={styles.divider} />
          </View>
        }
        ListEmptyComponent={
          comments.isPending ? undefined : (
            <AppText variant="caption" tone="subtle" align="center" style={styles.empty}>
              {t('feed.noComments')}
            </AppText>
          )
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={styles.list}
      />

      <View
        style={[
          styles.inputBar,
          { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: keyboardVisible ? spacing.sm : Math.max(insets.bottom, spacing.sm) },
        ]}
      >
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={setText}
          rows={WEB_SINGLE_ROW}
          placeholder={t('feed.commentPlaceholder')}
          placeholderTextColor={colors.placeholder}
          selectionColor={colors.primary}
          multiline
          maxLength={LIMITS.comment}
          onKeyPress={enterToSubmit(() => void send())}
          style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          accessibilityLabel={t('feed.commentPlaceholder')}
        />
        <Pressable
          onPress={send}
          disabled={!text.trim() || sending}
          accessibilityRole="button"
          accessibilityLabel={t('chat.send')}
          style={[styles.send, { backgroundColor: text.trim() ? colors.primary : colors.surfaceAlt, borderColor: 'transparent' }]}
        >
          <Ionicons name="send" size={17} color={text.trim() ? colors.onPrimary : colors.textSubtle} />
        </Pressable>
      </View>

      <Sheet visible={!!selectedComment} onClose={() => setSelectedComment(null)}>
        {selectedComment ? (
          <>
            {selectedComment.author_id !== userId ? (
              <SheetAction
                icon="flag-outline"
                label={t('common.report')}
                onPress={() => {
                  const comment = selectedComment;
                  setSelectedComment(null);
                  router.push({ pathname: '/report', params: { type: 'comment', id: comment.id } });
                }}
              />
            ) : null}
            {canDeleteComment(selectedComment) ? (
              <SheetAction icon="trash-outline" label={t('common.delete')} destructive onPress={() => removeComment(selectedComment)} />
            ) : null}
            <SheetAction icon="close" label={t('common.close')} onPress={() => setSelectedComment(null)} />
          </>
        ) : null}
      </Sheet>

      <Sheet visible={postMenu} onClose={() => setPostMenu(false)}>
        {item.author_id !== userId ? (
          <SheetAction
            icon="flag-outline"
            label={t('common.report')}
            onPress={() => {
              setPostMenu(false);
              router.push({ pathname: '/report', params: { type: 'post', id: item.id } });
            }}
          />
        ) : null}
        {item.author_id === userId || isStaff ? <SheetAction icon="trash-outline" label={t('common.delete')} destructive onPress={removePost} /> : null}
        <SheetAction icon="close" label={t('common.close')} onPress={() => setPostMenu(false)} />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  list: {
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  header: {
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  divider: {
    marginHorizontal: spacing.xxl,
  },
  empty: {
    marginTop: spacing.lg,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: 10,
    maxHeight: 120,
    fontFamily: fontAssets.body,
    fontSize: 16,
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
