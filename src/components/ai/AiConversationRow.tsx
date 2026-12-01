import Ionicons from '@expo/vector-icons/Ionicons';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { contextMenuProps } from '@/lib/web';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { radius, spacing } from '@/theme';
import type { AiConversation } from '@/types/models';
import { formatListTimestamp } from '@/utils/format';

interface AiConversationRowProps {
  conversation: AiConversation;
  onPress: (conversation: AiConversation) => void;
  onLongPress: (conversation: AiConversation) => void;
  /** Raderna bildar ett vitt kort: första och sista får rundade hörn. */
  first?: boolean;
  last?: boolean;
}

/** Förhandsvisningen utan textmarkering (**fet**, ## rubrik, - punkt). */
export function plainPreview(text: string): string {
  return text
    .replace(/\*\*/g, '')
    .replace(/^\s*(#{1,3}|[-*•])\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** En tidigare chatt med AI:n i AI-fliken. */
export const AiConversationRow = memo(function AiConversationRow({
  conversation,
  onPress,
  onLongPress,
  first = false,
  last = false,
}: AiConversationRowProps) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const title = conversation.title || t('ai.imageTitle');
  const preview = plainPreview(conversation.preview);

  return (
    <Pressable
      onPress={() => onPress(conversation)}
      onLongPress={() => onLongPress(conversation)}
      {...contextMenuProps(() => onLongPress(conversation))}
      accessibilityRole="button"
      accessibilityLabel={preview ? `${title}, ${preview}` : title}
      accessibilityHint={t('a11y.moreOptions')}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.surfaceAlt : colors.surface, borderColor: colors.border },
        first && styles.first,
        last && styles.last,
      ]}
    >
      <View style={[styles.icon, { backgroundColor: colors.goldSoft }]}>
        <Ionicons name={conversation.has_image ? 'image' : 'sparkles'} size={20} color={colors.gold} />
      </View>
      <View style={styles.text}>
        <View style={styles.titleLine}>
          <AppText variant="subheading" numberOfLines={1} style={styles.title}>
            {title}
          </AppText>
          <AppText variant="caption" tone="subtle">
            {formatListTimestamp(conversation.updated_at, locale, t)}
          </AppText>
        </View>
        {preview ? (
          <AppText variant="caption" tone="muted" numberOfLines={2} style={styles.preview}>
            {preview}
          </AppText>
        ) : null}
      </View>
      {last ? null : <View style={[styles.divider, { backgroundColor: colors.border }]} />}
    </Pressable>
  );
});

const ICON = 40;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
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
  icon: {
    width: ICON,
    height: ICON,
    borderRadius: ICON / 2,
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
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    fontSize: 16,
    lineHeight: 21,
  },
  preview: {
    fontSize: 14,
    lineHeight: 19,
  },
  divider: {
    position: 'absolute',
    left: spacing.md + ICON + spacing.md,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
});
