import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/providers/ThemeProvider';
import type { Reaction } from '@/types/models';

interface ReactionChipsProps {
  reactions: Reaction[];
  myId: string;
  onToggle: (emoji: string) => void;
  alignEnd: boolean;
}

export const ReactionChips = memo(function ReactionChips({ reactions, myId, onToggle, alignEnd }: ReactionChipsProps) {
  const { colors } = useTheme();

  const grouped = useMemo(() => {
    const map = new Map<string, { count: number; mine: boolean }>();
    for (const r of reactions) {
      const entry = map.get(r.emoji) ?? { count: 0, mine: false };
      entry.count += 1;
      entry.mine = entry.mine || r.user_id === myId;
      map.set(r.emoji, entry);
    }
    return [...map.entries()].sort((a, b) => b[1].count - a[1].count);
  }, [reactions, myId]);

  if (grouped.length === 0) return null;

  return (
    <View style={[styles.row, alignEnd ? styles.end : styles.start]}>
      {grouped.map(([emoji, { count, mine }]) => (
        <Pressable
          key={emoji}
          onPress={() => onToggle(emoji)}
          accessibilityRole="button"
          accessibilityLabel={`${emoji} ${count}`}
          accessibilityState={{ selected: mine }}
          style={[
            styles.chip,
            {
              backgroundColor: mine ? colors.primarySoft : colors.surfaceRaised,
              borderColor: mine ? colors.primary : colors.border,
            },
          ]}
        >
          <AppText style={styles.emoji} allowFontScaling={false}>
            {emoji}
          </AppText>
          {count > 1 ? (
            <AppText variant="captionStrong" color={colors.text} allowFontScaling={false}>
              {count}
            </AppText>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: -6,
    paddingHorizontal: 8,
  },
  start: {
    justifyContent: 'flex-start',
  },
  end: {
    justifyContent: 'flex-end',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  emoji: {
    fontSize: 14,
    lineHeight: 19,
  },
});
