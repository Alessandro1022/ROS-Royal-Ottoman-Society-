import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { RoleBadge } from '@/components/ui/Badge';
import { haptics } from '@/lib/haptics';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';
import type { MemberCard } from '@/types/models';

interface MemberRowProps {
  member: MemberCard;
  onPress?: (member: MemberCard) => void;
  onLongPress?: (member: MemberCard) => void;
  selected?: boolean;
  selectable?: boolean;
  subtitle?: string;
  badge?: ReactNode;
}

export const MemberRow = memo(function MemberRow({ member, onPress, onLongPress, selected = false, selectable = false, subtitle, badge }: MemberRowProps) {
  const { colors } = useTheme();
  const { t } = useI18n();

  return (
    <Pressable
      onPress={() => {
        haptics.select();
        onPress?.(member);
      }}
      onLongPress={onLongPress ? () => onLongPress(member) : undefined}
      accessibilityRole={selectable ? 'checkbox' : 'button'}
      accessibilityState={selectable ? { checked: selected } : undefined}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
    >
      <Avatar path={member.avatar_path} name={member.display_name} id={member.id} size={46} />
      <View style={[styles.body, { borderBottomColor: colors.border }]}>
        <View style={styles.texts}>
          <View style={styles.nameRow}>
            <AppText variant="subheading" numberOfLines={1} style={styles.name}>
              {member.display_name}
            </AppText>
            {badge ?? (member.role !== 'member' ? <RoleBadge label={t(`common.role.${member.role}`)} /> : null)}
          </View>
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {subtitle ?? `@${member.username}`}
          </AppText>
        </View>
        {selectable ? (
          <View
            style={[
              styles.check,
              {
                borderColor: selected ? colors.primary : colors.borderStrong,
                backgroundColor: selected ? colors.primary : 'transparent',
              },
            ]}
          >
            {selected ? <Ionicons name="checkmark" size={16} color={colors.onPrimary} /> : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    gap: spacing.md,
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingRight: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  name: {
    flexShrink: 1,
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
