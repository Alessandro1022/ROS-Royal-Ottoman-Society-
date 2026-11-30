import { useCallback, useState, type ReactElement } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { useMemberSearch } from '@/hooks/useMemberSearch';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';
import type { MemberCard } from '@/types/models';

import { MemberRow } from './MemberRow';

interface MemberPickerProps {
  selectedIds?: Set<string>;
  excludeIds?: Set<string>;
  multiple?: boolean;
  onSelect: (member: MemberCard) => void;
  header?: ReactElement | null;
}

/** Sökbar medlemslista för att starta chattar och välja gruppmedlemmar. */
export function MemberPicker({ selectedIds, excludeIds, multiple = false, onSelect, header }: MemberPickerProps) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const search = useMemberSearch(query);

  const members = excludeIds ? search.members.filter((m) => !excludeIds.has(m.id)) : search.members;

  const renderItem = useCallback(
    ({ item }: { item: MemberCard }) => (
      <MemberRow member={item} selectable={multiple} selected={selectedIds?.has(item.id)} onPress={onSelect} />
    ),
    [multiple, onSelect, selectedIds],
  );

  return (
    <FlatList
      data={members}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      extraData={selectedIds}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentInsetAdjustmentBehavior="automatic"
      onEndReached={() => {
        if (search.hasNextPage && !search.isFetchingNextPage) void search.fetchNextPage();
      }}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        <View>
          <View style={styles.search}>
            <TextField
              value={query}
              onChangeText={setQuery}
              placeholder={t('members.searchPlaceholder')}
              icon="search"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
          </View>
          {header}
        </View>
      }
      ListEmptyComponent={
        search.isPending ? (
          <ActivityIndicator color={colors.gold} style={styles.loader} />
        ) : (
          <EmptyState title={t('members.empty')} />
        )
      }
      ListFooterComponent={search.isFetchingNextPage ? <ActivityIndicator color={colors.gold} style={styles.loader} /> : undefined}
    />
  );
}

const styles = StyleSheet.create({
  search: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  loader: {
    marginVertical: spacing.xl,
  },
});
