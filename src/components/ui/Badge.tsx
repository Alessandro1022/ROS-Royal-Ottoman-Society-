import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets } from '@/theme';

import { AppText } from './AppText';

interface CountBadgeProps {
  count: number;
  muted?: boolean;
}

export function CountBadge({ count, muted = false }: CountBadgeProps) {
  const { colors } = useTheme();
  if (count <= 0) return null;
  const label = count > 99 ? '99+' : String(count);
  return (
    <View
      style={[styles.count, { backgroundColor: muted ? colors.textSubtle : colors.primary }]}
      accessibilityLabel={`${count}`}
    >
      <AppText style={styles.countText} color={muted ? colors.surface : colors.onPrimary} allowFontScaling={false}>
        {label}
      </AppText>
    </View>
  );
}

interface RoleBadgeProps {
  label: string;
  tone?: 'gold' | 'primary' | 'danger' | 'muted';
}

export function RoleBadge({ label, tone = 'gold' }: RoleBadgeProps) {
  const { colors } = useTheme();
  const color =
    tone === 'primary' ? colors.primary : tone === 'danger' ? colors.danger : tone === 'muted' ? colors.textSubtle : colors.gold;
  return (
    <View style={[styles.role, { borderColor: color }]}>
      <AppText variant="overline" color={color} allowFontScaling={false}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  count: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    fontFamily: fontAssets.bodySemiBold,
    fontSize: 12,
    lineHeight: 15,
  },
  role: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
});
