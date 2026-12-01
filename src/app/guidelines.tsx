import { StyleSheet, View } from 'react-native';

import { OrnamentDivider } from '@/components/ottoman/OrnamentDivider';
import { TulipMark } from '@/components/ottoman/TulipMark';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';

const RULES: TranslationKey[] = ['guidelines.rule1', 'guidelines.rule2', 'guidelines.rule3', 'guidelines.rule4', 'guidelines.rule5'];

export default function GuidelinesScreen() {
  const { t } = useI18n();
  const { colors } = useTheme();

  return (
    <Screen scroll pattern>
      <View style={styles.hero}>
        <TulipMark size={64} />
        <AppText variant="title" align="center">
          {t('guidelines.title')}
        </AppText>
        <OrnamentDivider style={styles.divider} />
        <AppText variant="body" tone="muted" align="center">
          {t('guidelines.intro')}
        </AppText>
      </View>

      <Card accent>
        {RULES.map((key, index) => (
          <View key={key} style={styles.rule}>
            <View style={[styles.number, { borderColor: colors.border }]}>
              <AppText variant="captionStrong" tone="gold">
                {index + 1}
              </AppText>
            </View>
            <AppText variant="body" style={styles.ruleText}>
              {t(key)}
            </AppText>
          </View>
        ))}
      </Card>

      <AppText variant="body" tone="muted">
        {t('guidelines.enforcement')}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  divider: {
    width: 180,
    marginVertical: spacing.xs,
  },
  rule: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  number: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleText: {
    flex: 1,
  },
});
