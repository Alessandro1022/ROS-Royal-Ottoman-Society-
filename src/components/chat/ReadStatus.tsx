import Ionicons from '@expo/vector-icons/Ionicons';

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

  if (message.status === 'sending') {
    return <Ionicons name="time-outline" size={13} color={color} accessibilityLabel="Skickas" />;
  }
  if (message.status === 'failed') {
    return <Ionicons name="alert-circle" size={14} color={colors.danger} accessibilityLabel="Misslyckades" />;
  }

  const read = readUntil !== null && toTime(message.created_at) <= readUntil;
  return (
    <Ionicons
      name={read ? 'checkmark-done' : 'checkmark'}
      size={15}
      color={read ? colors.readReceipt : color}
      accessibilityLabel={read ? 'Läst' : 'Skickat'}
    />
  );
}
