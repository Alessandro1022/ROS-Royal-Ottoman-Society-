import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Section } from '@/components/ui/Section';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { languages } from '@/i18n';
import type { ThemePreference } from '@/lib/preferences';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';

export default function AppearanceScreen() {
  const { t, language, setLanguage } = useI18n();
  const { colors, preference, setPreference, pattern, setPattern } = useTheme();

  return (
    <Screen scroll>
      <Section title={t('settings.theme')}>
        <View style={styles.segment}>
          <SegmentedControl<ThemePreference>
            value={preference}
            onChange={setPreference}
            options={[
              { value: 'system', label: t('settings.themeSystem') },
              { value: 'light', label: t('settings.themeLight') },
              { value: 'dark', label: t('settings.themeDark') },
            ]}
          />
        </View>
      </Section>

      <Section footer={t('settings.patternHint')}>
        <ListRow icon="grid-outline" title={t('settings.pattern')} switchValue={pattern} onSwitchChange={setPattern} divider={false} />
      </Section>

      <Section title={t('settings.language')}>
        {languages.map((option, index) => (
          <ListRow
            key={option.code}
            title={option.label}
            subtitle={option.english !== option.label ? option.english : undefined}
            onPress={() => setLanguage(option.code)}
            chevron={false}
            divider={index < languages.length - 1}
            right={
              language === option.code ? (
                <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
              ) : (
                <View style={styles.placeholder} />
              )
            }
          />
        ))}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  segment: {
    padding: spacing.md,
  },
  placeholder: {
    width: 22,
    height: 22,
  },
});
