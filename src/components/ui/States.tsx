import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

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
      <ActivityIndicator color={colors.primary} size="large" style={styles.spinner} />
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
  icon?: keyof typeof Ionicons.glyphMap;
}

/** Rund, mjukt färgad ikon överst i tomma lägen och fel. */
function StateIcon({ icon, tulip = false }: { icon: keyof typeof Ionicons.glyphMap; tulip?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.iconCircle, { backgroundColor: colors.primarySoft }]}>
      {tulip ? <TulipMark size={46} /> : <Ionicons name={icon} size={38} color={colors.primary} />}
    </View>
  );
}

export function EmptyState({ title, body, actionLabel, onAction, tulip = false, icon = 'sparkles-outline' }: EmptyStateProps) {
  return (
    <View style={styles.center}>
      <StateIcon icon={icon} tulip={tulip} />
      <AppText variant="heading" align="center" style={styles.title}>
        {title}
      </AppText>
      {body ? (
        <AppText variant="body" tone="muted" align="center" style={styles.body}>
          {body}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button title={actionLabel} icon="add" onPress={onAction} fullWidth={false} style={styles.action} />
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
      <StateIcon icon="cloud-offline-outline" />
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
    alignSelf: 'center',
  },
  iconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
});
