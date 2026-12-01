import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ArticleCover } from '@/components/library/ArticleCover';
import { CATEGORY_META } from '@/components/library/categories';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FilterChips } from '@/components/ui/FilterChips';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Section } from '@/components/ui/Section';
import { EmptyState, LoadingView } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { useArticle, useDeleteArticle, useSaveArticle } from '@/hooks/useLibrary';
import { confirmAction } from '@/lib/dialogs';
import { AppError, errorKey } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { pickImage, prepareImage, uploadImage } from '@/lib/media';
import { BUCKETS } from '@/lib/supabase';
import { useAuth, useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { radius, spacing } from '@/theme';
import { ARTICLE_CATEGORIES, type ArticleCategory } from '@/types/models';

/** Admins och moderatorer skriver och redigerar artiklar här. */
export default function EditArticleScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editingId = typeof id === 'string' && id ? id : null;
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const { isStaff } = useAuth();
  const { userId } = useMe();
  const toast = useToast();
  const existing = useArticle(editingId ?? undefined);
  const save = useSaveArticle();
  const remove = useDeleteArticle();

  const [category, setCategory] = useState<ArticleCategory>('history');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [body, setBody] = useState('');
  const [coverPath, setCoverPath] = useState<string | null>(null);
  const [localCover, setLocalCover] = useState<string | null>(null);
  const [published, setPublished] = useState(true);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Fyll i formuläret en gång när artikeln har laddats.
  const article = existing.data;
  if (article && loadedId !== article.id) {
    setLoadedId(article.id);
    setCategory(article.category);
    setTitle(article.title);
    setSummary(article.summary);
    setBody(article.body);
    setCoverPath(article.cover_path);
    setPublished(article.published);
  }

  if (!isStaff) return <EmptyState icon="lock-closed-outline" title={t('errors.notAllowed')} />;
  if (editingId && existing.isPending) return <LoadingView />;

  const chooseCover = async () => {
    try {
      const asset = await pickImage('library');
      if (!asset) return;
      const prepared = await prepareImage(asset.uri, 1600);
      setLocalCover(prepared.uri);
    } catch (error) {
      toast.show(t(error instanceof AppError ? error.key : errorKey(error)), 'error');
    }
  };

  const removeCover = () => {
    setLocalCover(null);
    setCoverPath(null);
  };

  const submit = async () => {
    if (title.trim().length < 3 || body.trim().length === 0) {
      toast.show(t('library.invalid'), 'info');
      return;
    }
    setBusy(true);
    try {
      const finalCover = localCover ? await uploadImage(BUCKETS.postMedia, userId, localCover) : coverPath;
      const savedId = await save.mutateAsync({
        id: editingId,
        input: {
          category,
          title: title.trim(),
          summary: summary.trim(),
          body: body.trim(),
          cover_path: finalCover,
          published,
        },
      });
      haptics.success();
      toast.show(t('library.saved'), 'success');
      if (editingId) router.back();
      else router.replace(`/article/${savedId}`);
    } catch (error) {
      toast.show(t(errorKey(error)), 'error');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = () => {
    if (!editingId) return;
    confirmAction({
      title: t('library.deleteConfirm'),
      cancelLabel: t('common.cancel'),
      confirmLabel: t('common.delete'),
      destructive: true,
      onConfirm: async () => {
        try {
          await remove.mutateAsync(editingId);
          toast.show(t('library.deleted'), 'success');
          router.dismissTo('/library');
        } catch (error) {
          toast.show(t(errorKey(error)), 'error');
        }
      },
    });
  };

  const chips = ARTICLE_CATEGORIES.map((value) => ({ value, label: t(CATEGORY_META[value].label) }));
  const hasCover = !!localCover || !!coverPath;

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: editingId ? t('library.editArticle') : t('library.newArticle') }} />
      <View style={styles.field}>
        <AppText variant="captionStrong" tone="muted">
          {t('library.fieldCategory')}
        </AppText>
        <FilterChips chips={chips} value={category} onChange={setCategory} />
      </View>

      <TextField label={t('library.fieldTitle')} value={title} onChangeText={setTitle} maxLength={140} returnKeyType="next" />
      <TextField
        label={t('library.fieldSummary')}
        hint={t('library.fieldSummaryHint')}
        value={summary}
        onChangeText={setSummary}
        maxLength={300}
        multiline
      />
      <TextField
        label={t('library.fieldBody')}
        hint={t('library.fieldBodyHint')}
        value={body}
        onChangeText={setBody}
        maxLength={40000}
        multiline
        style={styles.body}
        textAlignVertical="top"
      />

      <View style={styles.field}>
        {hasCover ? (
          <View style={[styles.coverBox, { borderColor: colors.border }]}>
            {localCover ? (
              <Image source={{ uri: localCover }} style={styles.coverImage} contentFit="cover" />
            ) : (
              <ArticleCover category={category} coverPath={coverPath} height={160} />
            )}
          </View>
        ) : null}
        <View style={styles.coverButtons}>
          <Button
            title={hasCover ? t('library.changeCover') : t('library.addCover')}
            icon="image-outline"
            variant="secondary"
            fullWidth={false}
            onPress={() => void chooseCover()}
          />
          {hasCover ? <Button title={t('library.removeCover')} variant="ghost" fullWidth={false} onPress={removeCover} /> : null}
        </View>
      </View>

      <Section footer={t('library.publishedHint')}>
        <ListRow title={t('library.published')} switchValue={published} onSwitchChange={setPublished} divider={false} />
      </Section>

      <Button title={t('common.save')} icon="checkmark" loading={busy} onPress={() => void submit()} />
      {editingId ? (
        <Button title={t('library.deleteArticle')} icon="trash-outline" variant="danger" loading={remove.isPending} onPress={confirmDelete} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: spacing.sm,
  },
  body: {
    minHeight: 220,
  },
  coverBox: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  coverImage: {
    width: '100%',
    height: 160,
  },
  coverButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
