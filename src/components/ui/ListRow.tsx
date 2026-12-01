import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { haptics } from '@/lib/haptics';
import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';

import { AppText } from './AppText';

interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  left?: ReactNode;
  right?: ReactNode;
  value?: string;
  onPress?: () => void;
  destructive?: boolean;
  chevron?: boolean;
  disabled?: boolean;
  switchValue?: boolean;
  onSwitchChange?: (value: boolean) => void;
  divider?: boolean;
}

export function ListRow({
  title,
  subtitle,
  icon,
  iconColor,
  left,
  right,
  value,
  onPress,
  destructive = false,
  chevron,
  disabled = false,
  switchValue,
  onSwitchChange,
  divider = true,
}: ListRowProps) {
  const { colors } = useTheme();
  const hasSwitch = typeof switchValue === 'boolean';
  const showChevron = chevron ?? (!!onPress && !hasSwitch && !destructive);
  const tint = destructive ? colors.danger : iconColor ?? colors.primary;

  return (
    <Pressable
      disabled={disabled || (!onPress && !hasSwitch)}
      onPress={() => {
        if (hasSwitch) {
          haptics.select();
          onSwitchChange?.(!switchValue);
          return;
        }
        haptics.tap();
        onPress?.();
      }}
      accessibilityRole={hasSwitch ? 'switch' : onPress ? 'button' : undefined}
      accessibilityState={hasSwitch ? { checked: switchValue, disabled } : { disabled }}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.border : 'transparent', opacity: disabled ? 0.5 : 1 },
      ]}
    >
      {left ?? (icon ? (
        <View style={[styles.iconBox, { backgroundColor: destructive ? 'transparent' : colors.surface }]}>
          <Ionicons name={icon} size={19} color={tint} />
        </View>
      ) : null)}
      <View style={[styles.body, divider && { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
        <View style={styles.texts}>
          <AppText variant="body" color={destructive ? colors.danger : colors.text} numberOfLines={1}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="caption" tone="muted" numberOfLines={2}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {value ? (
          <AppText variant="label" tone="subtle" numberOfLines={1} style={styles.value}>
            {value}
          </AppText>
        ) : null}
        {right}
        {hasSwitch ? (
          <Switch
            value={switchValue}
            onValueChange={(v) => {
              haptics.select();
              onSwitchChange?.(v);
            }}
            disabled={disabled}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors.surfaceRaised}
            ios_backgroundColor={colors.border}
            // react-native-web har annars en turkos knopp när reglaget är på.
            {...(Platform.OS === 'web' ? ({ activeThumbColor: colors.surfaceRaised } as object) : null)}
          />
        ) : null}
        {showChevron ? <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    gap: spacing.md,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingRight: spacing.lg,
    minHeight: 54,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  value: {
    maxWidth: 160,
  },
});
