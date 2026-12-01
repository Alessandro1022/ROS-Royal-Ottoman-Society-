import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Avatar, groupEmoji } from '@/components/ui/Avatar';
import { CountBadge } from '@/components/ui/Badge';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets, radius, spacing } from '@/theme';
import type { CommunityGroup } from '@/types/models';
import { formatListTimestamp, formatMemberCount } from '@/utils/format';

interface CommunityGroupRowProps {
  group: CommunityGroup;
  joining?: boolean;
  onPress: (group: CommunityGroup) => void;
  onJoin: (group: CommunityGroup) => void;
  /** Raderna i en sektion bildar ett vitt kort: första och sista får rundade hörn. */
  first?: boolean;
  last?: boolean;
}

/** En grupp eller kanal i Community-fliken, som i WhatsApp. */
export const CommunityGroupRow = memo(function CommunityGroupRow({
  group,
  joining = false,
  onPress,
  onJoin,
  first = false,
  last = false,
}: CommunityGroupRowProps) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const [pressed, setPressed] = useState(false);
  const unread = group.is_member && group.unread_count > 0;
  const channelIcon = group.admins_only && !group.avatar_path && !groupEmoji(group.title);

  const subtitle = group.is_member && group.last_message_at
    ? group.last_message_kind === 'image'
      ? t('chats.photo')
      : group.last_message_preview
        ? `${group.last_message_sender_name ? `${group.last_message_sender_name.split(' ')[0]}: ` : ''}${group.last_message_preview.replace(/\s+/g, ' ')}`
        : group.description || formatMemberCount(group.member_count, locale, t)
    : formatMemberCount(group.member_count, locale, t);

  // Raden och "Gå med"-knappen ligger bredvid varandra (inte nästlade) så att
  // båda går att nå med skärmläsare.
  return (
    <View
      style={[
        styles.row,
        { backgroundColor: pressed ? colors.surfaceAlt : colors.surface, borderColor: colors.border },
        first && styles.first,
        last && styles.last,
      ]}
    >
      <Pressable
        onPress={() => onPress(group)}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        accessibilityRole="button"
        accessibilityLabel={`${group.title}, ${subtitle}`}
        style={styles.main}
      >
        {channelIcon ? (
          <View style={[styles.channel, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="megaphone" size={24} color={colors.primary} />
          </View>
        ) : (
          <Avatar path={group.avatar_path} name={group.title} id={group.conversation_id} size={52} group />
        )}

        <View style={styles.text}>
          <View style={styles.titleLine}>
            <AppText variant="subheading" numberOfLines={1} style={styles.title}>
              {group.title}
            </AppText>
            {group.admins_only ? <Ionicons name="lock-closed" size={13} color={colors.textSubtle} /> : null}
          </View>
          <AppText variant="caption" tone={unread ? 'default' : 'muted'} numberOfLines={1} style={styles.subtitle}>
            {subtitle}
          </AppText>
        </View>

        {group.is_member ? (
          <View style={styles.meta}>
            {group.last_message_at ? (
              <AppText variant="caption" color={unread ? colors.primary : colors.textSubtle} style={unread ? styles.metaStrong : undefined}>
                {formatListTimestamp(group.last_message_at, locale, t)}
              </AppText>
            ) : null}
            <CountBadge count={group.unread_count} />
          </View>
        ) : null}
      </Pressable>

      {group.is_member ? null : (
        <Pressable
          onPress={() => onJoin(group)}
          disabled={joining}
          accessibilityRole="button"
          accessibilityLabel={`${t('community.join')} ${group.title}`}
          hitSlop={6}
          style={({ pressed: joinPressed }) => [styles.join, { backgroundColor: colors.primarySoft, opacity: joinPressed ? 0.7 : 1 }]}
        >
          {joining ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <AppText variant="label" color={colors.primary} style={styles.metaStrong}>
              {t('community.join')}
            </AppText>
          )}
        </Pressable>
      )}

      {last ? null : <View style={[styles.divider, { backgroundColor: colors.border }]} />}
    </View>
  );
});

const AVATAR = 52;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: spacing.md,
    marginHorizontal: spacing.lg,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  first: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  last: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.md,
    paddingVertical: spacing.md,
  },
  channel: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    gap: 2,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    flexShrink: 1,
    fontSize: 17,
    lineHeight: 22,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 20,
  },
  meta: {
    alignItems: 'flex-end',
    gap: 4,
    minWidth: 44,
  },
  metaStrong: {
    fontFamily: fontAssets.bodySemiBold,
  },
  join: {
    minWidth: 76,
    height: 34,
    marginLeft: spacing.sm,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  divider: {
    position: 'absolute',
    left: spacing.md + AVATAR + spacing.md,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});
