import Ionicons from '@expo/vector-icons/Ionicons';

import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import type { Message } from '@/types/models';
import { toTime } from '@/utils/dates';

interface ReadStatusProps {
  message: Message;
  readUntil: number | null;
  color: string;
}

/** Klocka (skickas), bock (skickat), guldfärgad dubbelbock (läst av alla). */
export function ReadStatus({ message, readUntil, color }: ReadStatusProps) {
  const { colors } = useTheme();
  const { t } = useI18n();

  if (message.status === 'sending') {
    return <Ionicons name="time-outline" size={13} color={color} accessibilityLabel={t('a11y.sending')} />;
  }
  if (message.status === 'failed') {
    return <Ionicons name="alert-circle" size={14} color={colors.danger} accessibilityLabel={t('a11y.failed')} />;
  }

  const read = readUntil !== null && toTime(message.created_at) <= readUntil;
  return (
    <Ionicons
      name={read ? 'checkmark-done' : 'checkmark'}
      size={15}
      color={read ? colors.readReceipt : color}
      accessibilityLabel={read ? t('a11y.read') : t('a11y.sent')}
    />
  );
}
