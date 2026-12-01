import Ionicons from '@expo/vector-icons/Ionicons';
import { forwardRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';

import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets, radius, spacing } from '@/theme';

import { AppText } from './AppText';

interface TextFieldProps extends TextInputProps {
  label?: string;
  hint?: string;
  error?: string | null;
  success?: string | null;
  icon?: keyof typeof Ionicons.glyphMap;
  secureToggle?: boolean;
  counter?: boolean;
}

export const TextField = forwardRef<TextInputInstance, TextFieldProps>(function TextField(
  { label, hint, error, success, icon, secureToggle, counter, style, multiline, maxLength, value, secureTextEntry, onFocus, onBlur, ...rest },
  ref,
) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);

  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;
  const isSecure = secureToggle ? hidden : secureTextEntry;

  return (
    <View style={styles.wrapper}>
      {label ? (
        <AppText variant="label" tone="muted" style={styles.label}>
          {label}
        </AppText>
      ) : null}
      <View
        style={[
          styles.field,
          multiline && styles.multiline,
          { backgroundColor: colors.surface, borderColor, borderWidth: focused || error ? 1.5 : 1 },
        ]}
      >
        {icon ? <Ionicons name={icon} size={18} color={colors.textSubtle} style={styles.icon} /> : null}
        <TextInput
          ref={ref}
          value={value}
          placeholderTextColor={colors.placeholder}
          selectionColor={colors.primary}
          cursorColor={colors.primary}
          multiline={multiline}
          maxLength={maxLength}
          secureTextEntry={isSecure}
          accessibilityLabel={label}
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, multiline && styles.inputMultiline, { color: colors.text }, style]}
        />
        {secureToggle ? (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={hidden ? t('a11y.showPassword') : t('a11y.hidePassword')}
          >
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.textSubtle} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.footer}>
        {error ? (
          <AppText variant="caption" tone="danger" style={styles.flex}>
            {error}
          </AppText>
        ) : success ? (
          <AppText variant="caption" tone="success" style={styles.flex}>
            {success}
          </AppText>
        ) : hint ? (
          <AppText variant="caption" tone="subtle" style={styles.flex}>
            {hint}
          </AppText>
        ) : (
          <View style={styles.flex} />
        )}
        {counter && maxLength ? (
          <AppText variant="caption" tone="subtle">
            {(value ?? '').length}/{maxLength}
          </AppText>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  label: {
    marginLeft: spacing.xxs,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 50,
  },
  multiline: {
    alignItems: 'flex-start',
    paddingVertical: spacing.sm,
  },
  icon: {
    marginRight: spacing.sm,
  },
  input: {
    flex: 1,
    fontFamily: fontAssets.body,
    fontSize: 16,
    paddingVertical: spacing.sm,
  },
  inputMultiline: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
    minHeight: 16,
    paddingHorizontal: spacing.xxs,
  },
  flex: {
    flex: 1,
  },
});
