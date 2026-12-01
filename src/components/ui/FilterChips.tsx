import { Pressable, ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { haptics } from '@/lib/haptics';
import { useTheme } from '@/providers/ThemeProvider';
import { radius, spacing } from '@/theme';

import { AppText } from './AppText';

export interface Chip<T extends string> {
  value: T;
  label: string;
  count?: number;
}

interface FilterChipsProps<T extends string> {
  chips: Chip<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}

/** Filterknappar i pillerform (Alla · Olästa · Grupper), som i WhatsApp. */
export function FilterChips<T extends string>({ chips, value, onChange, style }: FilterChipsProps<T>) {
  const { colors } = useTheme();

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, style]}>
      {chips.map((chip) => {
        const active = chip.value === value;
        return (
          <Pressable
            key={chip.value}
            onPress={() => {
              haptics.select();
              onChange(chip.value);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: active ? colors.primarySoft : colors.surface,
                borderColor: active ? colors.primarySoft : colors.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <AppText variant="label" color={active ? colors.primary : colors.textMuted}>
              {chip.count ? `${chip.label} ${chip.count > 99 ? '99+' : chip.count}` : chip.label}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.sm,
  },
  chip: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
