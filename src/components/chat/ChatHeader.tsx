import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { IconButton } from '@/components/ui/IconButton';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';

interface ChatHeaderProps {
  title: string;
  subtitle?: string | null;
  subtitleHighlight?: boolean;
  avatarPath: string | null;
  avatarId: string | null;
  isGroup: boolean;
  online?: boolean;
  onPressInfo: () => void;
}

/** Egen rubrikrad för chattvyn (så att tangentbordshanteringen blir exakt). */
export function ChatHeader({ title, subtitle, subtitleHighlight, avatarPath, avatarId, isGroup, online, onPressInfo }: ChatHeaderProps) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <View
      style={[
        styles.root,
        { paddingTop: insets.top + spacing.xs, backgroundColor: colors.surface, borderBottomColor: colors.border },
      ]}
    >
      <IconButton
        name="chevron-back"
        label={t('common.back')}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/chats'))}
        size={26}
      />
      <Pressable
        onPress={onPressInfo}
        style={styles.center}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${subtitle ?? ''}`}
      >
        <Avatar path={avatarPath} name={title} id={avatarId} group={isGroup} size={40} ring={isGroup} online={online} />
        <View style={styles.texts}>
          <AppText variant="subheading" numberOfLines={1}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="caption" numberOfLines={1} color={subtitleHighlight ? colors.turquoise : colors.textMuted}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      <IconButton name="ellipsis-vertical" label={t('a11y.chatInfo')} onPress={onPressInfo} size={22} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    gap: spacing.xs,
  },
  center: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  texts: {
    flex: 1,
  },
});
