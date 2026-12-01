import Ionicons from '@expo/vector-icons/Ionicons';
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/IconButton';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { haptics } from '@/lib/haptics';
import { enterToSubmit } from '@/lib/web';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets, spacing } from '@/theme';
import type { Message } from '@/types/models';
import { LIMITS } from '@/utils/validation';
import { oneLine } from '@/utils/text';

const MAX_INPUT_HEIGHT = 130;
const IS_WEB = Platform.OS === 'web';

export interface ComposerHandle {
  focus: () => void;
  setText: (text: string) => void;
}

interface ComposerProps {
  replyTo: Message | null;
  editing: Message | null;
  replyName: string;
  disabled?: boolean;
  disabledReason?: string;
  onSend: (text: string) => void;
  onAttach: () => void;
  onTyping: () => void;
  onCancelReply: () => void;
  onCancelEdit: () => void;
}

export const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer(
  { replyTo, editing, replyName, disabled = false, disabledReason, onSend, onAttach, onTyping, onCancelReply, onCancelEdit },
  ref,
) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const inputRef = useRef<TextInputInstance>(null);
  const [text, setText] = useState('');

  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
    setText: (value: string) => setText(value),
  }));

  // På webben är fältet en <textarea>: börja på en rad och väx med texten
  // (upp till MAX_INPUT_HEIGHT), som i WhatsApp. I mobilen sköter RN det själv.
  useLayoutEffect(() => {
    if (!IS_WEB) return;
    const node = inputRef.current as unknown as HTMLTextAreaElement | null;
    if (!node?.style) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, MAX_INPUT_HEIGHT)}px`;
  }, [text, disabled]);

  const canSend = text.trim().length > 0;
  const bottomPadding = keyboardVisible ? spacing.sm : Math.max(insets.bottom, spacing.sm);

  const submit = () => {
    if (!canSend) return;
    haptics.tap();
    onSend(text);
    setText('');
  };

  if (disabled) {
    return (
      <View style={[styles.disabled, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: bottomPadding + spacing.xs }]}>
        <Ionicons name="lock-closed-outline" size={16} color={colors.textSubtle} />
        <AppText variant="caption" tone="muted" align="center">
          {disabledReason ?? t('chat.cannotSend')}
        </AppText>
      </View>
    );
  }

  const contextBar = editing ? (
    <ContextBar
      icon="create-outline"
      title={t('chat.editing')}
      body={oneLine(editing.body)}
      onClose={() => {
        onCancelEdit();
        setText('');
      }}
    />
  ) : replyTo ? (
    <ContextBar
      icon="arrow-undo-outline"
      title={t('chat.replyingTo', { name: replyName })}
      body={replyTo.kind === 'image' ? t('chats.photo') : oneLine(replyTo.body)}
      onClose={onCancelReply}
    />
  ) : null;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: bottomPadding }]}>
      {contextBar}
      <View style={styles.row}>
        {!editing ? <IconButton name="add-circle-outline" label={t('chat.library')} onPress={onAttach} size={26} /> : <View style={styles.spacer} />}
        <View style={[styles.inputBox, { backgroundColor: colors.input, borderColor: 'transparent' }]}>
          <TextInput
            ref={inputRef}
            value={text}
            onChangeText={(value) => {
              setText(value);
              if (value.length > 0) onTyping();
            }}
            placeholder={t('chat.placeholder')}
            placeholderTextColor={colors.placeholder}
            selectionColor={colors.primary}
            cursorColor={colors.primary}
            multiline
            rows={IS_WEB ? 1 : undefined}
            maxLength={LIMITS.message}
            onKeyPress={enterToSubmit(submit)}
            style={[styles.input, { color: colors.text }]}
            accessibilityLabel={t('chat.placeholder')}
          />
        </View>
        <Pressable
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel={t('chat.send')}
          onPress={submit}
          style={({ pressed }) => [
            styles.send,
            {
              backgroundColor: canSend ? (pressed ? colors.primaryPressed : colors.primary) : colors.surfaceAlt,
              borderColor: 'transparent',
            },
          ]}
        >
          <Ionicons name={editing ? 'checkmark' : 'send'} size={18} color={canSend ? colors.onPrimary : colors.textSubtle} />
        </Pressable>
      </View>
    </View>
  );
});

function ContextBar({
  icon,
  title,
  body,
  onClose,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={[styles.context, { borderLeftColor: colors.primary, backgroundColor: colors.surfaceAlt }]}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <View style={styles.contextText}>
        <AppText variant="captionStrong" tone="primary" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {body}
        </AppText>
      </View>
      <IconButton name="close" label={t('common.cancel')} size={18} onPress={onClose} color={colors.textMuted} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  spacer: {
    width: spacing.sm,
  },
  inputBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: spacing.md,
    minHeight: 42,
    justifyContent: 'center',
  },
  input: {
    fontFamily: fontAssets.body,
    fontSize: 16,
    lineHeight: 21,
    maxHeight: MAX_INPUT_HEIGHT,
    paddingTop: 10,
    paddingBottom: 10,
  },
  send: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  context: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderLeftWidth: 3,
    borderRadius: 10,
    paddingLeft: spacing.md,
    paddingVertical: 4,
    marginHorizontal: spacing.xs,
  },
  contextText: {
    flex: 1,
  },
  disabled: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.xl,
  },
});
