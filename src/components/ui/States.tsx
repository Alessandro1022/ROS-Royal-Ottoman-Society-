import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { StarMedallion } from '@/components/ottoman/StarMedallion';
import { TulipMark } from '@/components/ottoman/TulipMark';
import type { TranslationKey } from '@/i18n';
import { errorKey } from '@/lib/errors';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';

export function LoadingView({ label }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.center} accessibilityRole="progressbar">
      <TulipMark size={56} />
      <ActivityIndicator color={colors.gold} style={styles.spinner} />
      {label ? (
        <AppText variant="caption" tone="muted">
          {label}
        </AppText>
      ) : null}
    </View>
  );
}

interface EmptyStateProps {
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  tulip?: boolean;
}

export function EmptyState({ title, body, actionLabel, onAction, tulip = false }: EmptyStateProps) {
  return (
    <View style={styles.center}>
      {tulip ? <TulipMark size={72} /> : <StarMedallion size={72} />}
      <AppText variant="heading" align="center" style={styles.title}>
        {title}
      </AppText>
      {body ? (
        <AppText variant="body" tone="muted" align="center" style={styles.body}>
          {body}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button title={actionLabel} onPress={onAction} fullWidth={false} style={styles.action} />
      ) : null}
    </View>
  );
}

interface ErrorViewProps {
  error: unknown;
  onRetry?: () => void;
  messageKey?: TranslationKey;
}

export function ErrorView({ error, onRetry, messageKey }: ErrorViewProps) {
  const { t } = useI18n();
  return (
    <View style={styles.center}>
      <StarMedallion size={64} />
      <AppText variant="body" tone="muted" align="center" style={styles.body}>
        {t(messageKey ?? errorKey(error))}
      </AppText>
      {onRetry ? <Button title={t('common.retry')} onPress={onRetry} variant="secondary" fullWidth={false} style={styles.action} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
    gap: spacing.sm,
  },
  spinner: {
    marginTop: spacing.sm,
  },
  title: {
    marginTop: spacing.md,
  },
  body: {
    maxWidth: 320,
  },
  action: {
    marginTop: spacing.lg,
  },
});
