import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { radius, spacing } from '@/theme';
import type { ArticleListItem } from '@/types/models';
import { formatDate } from '@/utils/format';

import { ArticleCover } from './ArticleCover';
import { CATEGORY_META } from './categories';

interface ArticleCardProps {
  article: ArticleListItem;
  onPress: (article: ArticleListItem) => void;
}

export const ArticleCard = memo(function ArticleCard({ article, onPress }: ArticleCardProps) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const meta = CATEGORY_META[article.category] ?? CATEGORY_META.history;
  const author = article.author?.display_name ?? t('app.name');

  return (
    <Pressable
      onPress={() => onPress(article)}
      accessibilityRole="button"
      accessibilityLabel={`${article.title}. ${t(meta.label)}`}
      style={({ pressed }) => [styles.card, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 }]}
    >
      <ArticleCover category={article.category} coverPath={article.cover_path} height={132} />
      <View style={styles.body}>
        <View style={styles.metaRow}>
          <AppText variant="overline" color={meta.color(colors)}>
            {t(meta.label)}
          </AppText>
          {!article.published ? (
            <View style={[styles.draft, { backgroundColor: colors.goldSoft }]}>
              <AppText variant="captionStrong" color={colors.gold}>
                {t('library.draft')}
              </AppText>
            </View>
          ) : null}
        </View>
        <AppText variant="heading" numberOfLines={2}>
          {article.title}
        </AppText>
        {article.summary ? (
          <AppText variant="body" tone="muted" numberOfLines={2}>
            {article.summary}
          </AppText>
        ) : null}
        <AppText variant="caption" tone="subtle" numberOfLines={1}>
          {author} · {formatDate(article.published_at, locale)}
        </AppText>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  body: {
    padding: spacing.lg,
    gap: spacing.xs,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  draft: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
});
