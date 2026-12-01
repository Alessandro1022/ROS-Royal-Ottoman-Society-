import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Sheet, SheetAction } from '@/components/ui/Sheet';
import { haptics } from '@/lib/haptics';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';
import type { Message } from '@/types/models';
import { EDIT_WINDOW_MS, QUICK_REACTIONS } from '@/utils/constants';
import { toTime } from '@/utils/dates';

interface MessageActionsSheetProps {
  message: Message | null;
  /** När menyn öppnades (ms) – avgör om meddelandet fortfarande går att redigera. */
  openedAt: number;
  myId: string;
  canModerate: boolean;
  canWrite: boolean;
  onClose: () => void;
  onReact: (message: Message, emoji: string) => void;
  onReply: (message: Message) => void;
  onCopy: (message: Message) => void;
  onEdit: (message: Message) => void;
  onDelete: (message: Message) => void;
  onReport: (message: Message) => void;
}

export function MessageActionsSheet({
  message,
  openedAt,
  myId,
  canModerate,
  canWrite,
  onClose,
  onReact,
  onReply,
  onCopy,
  onEdit,
  onDelete,
  onReport,
}: MessageActionsSheetProps) {
  const { colors } = useTheme();
  const { t } = useI18n();

  if (!message) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;

  const mine = message.sender_id === myId;
  const deleted = !!message.deleted_at;
  const canEdit = mine && canWrite && message.kind === 'text' && !deleted && openedAt - toTime(message.created_at) < EDIT_WINDOW_MS;
  const canDelete = !deleted && (mine || canModerate);
  const myReaction = message.reactions.find((r) => r.user_id === myId)?.emoji;

  const run = (action: (m: Message) => void) => () => {
    onClose();
    action(message);
  };

  return (
    <Sheet visible onClose={onClose}>
      {!deleted && canWrite ? (
        <View style={[styles.reactions, { borderBottomColor: colors.border }]}>
          {QUICK_REACTIONS.map((emoji) => (
            <Pressable
              key={emoji}
              accessibilityRole="button"
              accessibilityLabel={emoji}
              onPress={() => {
                haptics.select();
                onClose();
                onReact(message, emoji);
              }}
              style={[
                styles.reaction,
                { backgroundColor: myReaction === emoji ? colors.primarySoft : colors.surfaceAlt, borderColor: myReaction === emoji ? colors.primary : 'transparent' },
              ]}
            >
              <AppText style={styles.emoji} allowFontScaling={false}>
                {emoji}
              </AppText>
            </Pressable>
          ))}
        </View>
      ) : null}

      {!deleted && canWrite ? <SheetAction icon="arrow-undo-outline" label={t('chat.reply')} onPress={run(onReply)} /> : null}
      {!deleted && message.body ? <SheetAction icon="copy-outline" label={t('common.copy')} onPress={run(onCopy)} /> : null}
      {canEdit ? <SheetAction icon="create-outline" label={t('common.edit')} onPress={run(onEdit)} /> : null}
      {!mine && !deleted && message.sender_id ? <SheetAction icon="flag-outline" label={t('common.report')} onPress={run(onReport)} /> : null}
      {canDelete ? <SheetAction icon="trash-outline" label={t('chat.deleteForEveryone')} onPress={run(onDelete)} destructive /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  reactions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    marginBottom: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  reaction: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: {
    fontSize: 24,
    lineHeight: 30,
  },
});
