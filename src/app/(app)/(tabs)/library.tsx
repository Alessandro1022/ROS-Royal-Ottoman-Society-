import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { ArticleCard } from '@/components/library/ArticleCard';
import { CATEGORY_META } from '@/components/library/categories';
import { AppText } from '@/components/ui/AppText';
import { FilterChips } from '@/components/ui/FilterChips';
import { IconButton } from '@/components/ui/IconButton';
import { SearchBar } from '@/components/ui/SearchBar';
import { SetupNotice } from '@/components/ui/SetupNotice';
import { EmptyState, ErrorView, LoadingView } from '@/components/ui/States';
import { TabScreen } from '@/components/ui/TabScreen';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useArticles } from '@/hooks/useLibrary';
import { isMissingBackend } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { radius, spacing } from '@/theme';
import { ARTICLE_CATEGORIES, type ArticleCategory, type ArticleListItem } from '@/types/models';

type Filter = ArticleCategory | 'all';

/** Biblioteket: artiklar om historia och kultur, och vägen till Ask AI. */
export default function LibraryScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const { isStaff } = useAuth();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 300);
  const articles = useArticles(filter, debounced);
  const [refreshing, setRefreshing] = useState(false);

  const chips = useMemo(
    () => [
      { value: 'all' as Filter, label: t('library.all') },
      ...ARTICLE_CATEGORIES.map((category) => ({ value: category as Filter, label: t(CATEGORY_META[category].label) })),
    ],
    [t],
  );

  const open = useCallback((article: ArticleListItem) => router.push(`/article/${article.id}`), [router]);

  const onRefresh = async () => {
    setRefreshing(true);
    await articles.refetch();
    setRefreshing(false);
  };

  const setupNeeded = articles.isError && isMissingBackend(articles.error);

  const title = t('tabs.library');
  const newButton = isStaff ? (
    <IconButton name="create-outline" label={t('library.newArticle')} onPress={() => router.push('/edit-article')} />
  ) : null;
  if (articles.isPending) {
    return (
      <TabScreen title={title} right={newButton}>
        <LoadingView />
      </TabScreen>
    );
  }
  if (articles.isError && !articles.data && !setupNeeded) {
    return (
      <TabScreen title={title} right={newButton}>
        <ErrorView error={articles.error} onRetry={() => void articles.refetch()} />
      </TabScreen>
    );
  }

  const header = (
    <View style={styles.header}>
      <Pressable
        onPress={() => router.push('/ai/new')}
        accessibilityRole="button"
        accessibilityLabel={t('ai.title')}
        style={({ pressed }) => [styles.aiCard, { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1 }]}
      >
        <View style={styles.aiIcon}>
          <Ionicons name="sparkles" size={24} color={colors.primary} />
        </View>
        <View style={styles.aiText}>
          <AppText variant="subheading" color={colors.onPrimary}>
            {t('ai.title')}
          </AppText>
          <AppText variant="caption" color={colors.onPrimary} style={styles.aiBody}>
            {t('library.aiCardBody')}
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.onPrimary} />
      </Pressable>

      {setupNeeded ? (
        <SetupNotice />
      ) : (
        <>
          <SearchBar value={search} onChangeText={setSearch} placeholder={t('library.search')} />
          <View style={styles.chips}>
            <FilterChips chips={chips} value={filter} onChange={setFilter} style={styles.chipsContent} />
          </View>
        </>
      )}
    </View>
  );

  const searching = debounced.trim().length > 0 || filter !== 'all';

  return (
    <TabScreen title={title} right={newButton}>
      <FlatList
        data={setupNeeded ? [] : articles.data ?? []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <ArticleCard article={item} onPress={open} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          setupNeeded ? undefined : searching ? (
            <EmptyState icon="search-outline" title={t('library.noResults')} />
          ) : (
            <EmptyState icon="book-outline" title={t('library.emptyTitle')} body={t('library.emptyBody')} />
          )
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      />
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  aiCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
  },
  aiIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiText: {
    flex: 1,
    gap: 2,
  },
  aiBody: {
    opacity: 0.9,
  },
  chips: {
    marginHorizontal: -spacing.lg,
  },
  chipsContent: {
    paddingHorizontal: spacing.lg,
  },
  separator: {
    height: spacing.lg,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxxl,
  },
});
