import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { readingMinutes } from '@/api/library';
import { ArticleCover } from '@/components/library/ArticleCover';
import { CATEGORY_META } from '@/components/library/categories';
import { OrnamentDivider } from '@/components/ottoman/OrnamentDivider';
import { TulipMark } from '@/components/ottoman/TulipMark';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { RichText } from '@/components/ui/RichText';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/States';
import { useArticle } from '@/hooks/useLibrary';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets, layout, spacing } from '@/theme';
import { formatDate } from '@/utils/format';

/** Läsvy för en artikel i biblioteket. */
export default function ArticleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const { isStaff } = useAuth();
  const insets = useSafeAreaInsets();
  const article = useArticle(id);

  const headerRight = isStaff
    ? () => <IconButton name="create-outline" label={t('library.editArticle')} onPress={() => router.push({ pathname: '/edit-article', params: { id } })} />
    : undefined;

  if (article.isPending) return <LoadingView />;
  if (article.isError) return <ErrorView error={article.error} onRetry={() => void article.refetch()} />;
  if (!article.data) return <EmptyState icon="book-outline" title={t('errors.notFound')} />;

  const item = article.data;
  const meta = CATEGORY_META[item.category] ?? CATEGORY_META.history;
  const tint = meta.color(colors);

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <Stack.Screen options={{ title: '', headerRight }} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxxl }}>
        <ArticleCover category={item.category} coverPath={item.cover_path} height={220} />
        <View style={styles.content}>
          <View style={styles.kicker}>
            <AppText variant="overline" color={tint}>
              {t(meta.label)}
            </AppText>
            {!item.published ? (
              <AppText variant="overline" color={colors.gold}>
                · {t('library.draft')}
              </AppText>
            ) : null}
          </View>

          <AppText style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            {item.title}
          </AppText>
          {item.summary ? (
            <AppText variant="body" tone="muted" style={styles.summary}>
              {item.summary}
            </AppText>
          ) : null}

          <View style={styles.byline}>
            {item.author ? (
              <Avatar path={item.author.avatar_path} name={item.author.display_name} id={item.author.id} size={36} />
            ) : (
              <View style={[styles.society, { backgroundColor: colors.primarySoft }]}>
                <TulipMark size={22} />
              </View>
            )}
            <View style={styles.bylineText}>
              <AppText variant="captionStrong" numberOfLines={1}>
                {item.author?.display_name ?? t('app.name')}
              </AppText>
              <AppText variant="caption" tone="subtle" numberOfLines={1}>
                {formatDate(item.published_at, locale)} · {t('library.readTime', { minutes: readingMinutes(item.body) })}
              </AppText>
            </View>
          </View>

          <OrnamentDivider />

          <RichText source={item.body} />

          <Button
            title={t('library.askAbout')}
            icon="sparkles"
            variant="secondary"
            onPress={() => router.push({ pathname: '/ai/[id]', params: { id: 'new', q: t('library.askAboutPrompt', { title: item.title }) } })}
            style={styles.ask}
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    gap: spacing.lg,
  },
  kicker: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  title: {
    fontFamily: fontAssets.displayBold,
    fontSize: 34,
    lineHeight: 38,
    marginTop: -spacing.sm,
  },
  summary: {
    fontSize: 18,
    lineHeight: 26,
  },
  byline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  society: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bylineText: {
    flex: 1,
  },
  ask: {
    marginTop: spacing.lg,
  },
});
