import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import type { TypingUser } from '@/hooks/useConversationChannel';
import { NATIVE_DRIVER } from '@/lib/web';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';

function Dot({ delay, color }: { delay: number; color: string }) {
  const [value] = useState(() => new Animated.Value(0.3));

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(value, { toValue: 1, duration: 320, useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(value, { toValue: 0.3, duration: 320, useNativeDriver: NATIVE_DRIVER }),
        Animated.delay(480 - delay),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [delay, value]);

  return <Animated.View style={[styles.dot, { backgroundColor: color, opacity: value }]} />;
}

export function typingLabel(users: TypingUser[], t: ReturnType<typeof useI18n>['t']): string | null {
  if (users.length === 0) return null;
  if (users.length === 1) return t('chat.typing', { name: users[0].name.split(' ')[0] });
  return t('chat.typingMany');
}

export function TypingIndicator({ users }: { users: TypingUser[] }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const label = typingLabel(users, t);
  if (!label) return null;

  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      <View style={[styles.bubble, { backgroundColor: colors.bubbleTheirs, borderColor: colors.border }]}>
        <Dot delay={0} color={colors.textSubtle} />
        <Dot delay={160} color={colors.textSubtle} />
        <Dot delay={320} color={colors.textSubtle} />
      </View>
      <AppText variant="caption" tone="muted" numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
  },
  bubble: {
    flexDirection: 'row',
    gap: 4,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
