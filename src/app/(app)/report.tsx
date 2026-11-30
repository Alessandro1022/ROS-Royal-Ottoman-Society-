import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { submitReport, type ReportTarget } from '@/api/moderation';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Section } from '@/components/ui/Section';
import { TextField } from '@/components/ui/TextField';
import type { TranslationKey } from '@/i18n';
import { errorKey } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import type { ReportReason } from '@/types/models';
import { LIMITS } from '@/utils/validation';

const REASONS: { value: ReportReason; key: TranslationKey }[] = [
  { value: 'spam', key: 'report.reason.spam' },
  { value: 'harassment', key: 'report.reason.harassment' },
  { value: 'hate', key: 'report.reason.hate' },
  { value: 'violence', key: 'report.reason.violence' },
  { value: 'sexual', key: 'report.reason.sexual' },
  { value: 'other', key: 'report.reason.other' },
];

function parseTarget(type?: string, id?: string): ReportTarget | null {
  if (!id) return null;
  if (type === 'message' || type === 'post' || type === 'comment' || type === 'user') return { type, id };
  return null;
}

export default function ReportScreen() {
  const params = useLocalSearchParams<{ type?: string; id?: string }>();
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);

  const target = parseTarget(params.type, params.id);

  const submit = async () => {
    if (!target || !reason) return;
    setSending(true);
    try {
      await submitReport(target, reason, details);
      haptics.success();
      toast.show(t('report.thanks'), 'success');
      router.back();
    } catch (error) {
      toast.show(t(errorKey(error)), 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen scroll>
      <Section title={t('report.reason')}>
        {REASONS.map((option, index) => (
          <ListRow
            key={option.value}
            title={t(option.key)}
            onPress={() => setReason(option.value)}
            chevron={false}
            divider={index < REASONS.length - 1}
            right={
              reason === option.value ? <Ionicons name="checkmark-circle" size={22} color={colors.primary} /> : <View style={styles.placeholder} />
            }
          />
        ))}
      </Section>
      <TextField
        label={`${t('report.details')} (${t('common.optional')})`}
        value={details}
        onChangeText={setDetails}
        multiline
        maxLength={LIMITS.reportDetails}
        counter
      />
      <AppText variant="caption" tone="subtle">
        {t('guidelines.enforcement')}
      </AppText>
      <Button title={t('report.submit')} icon="flag" onPress={submit} loading={sending} disabled={!target || !reason} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    width: 22,
    height: 22,
  },
});
