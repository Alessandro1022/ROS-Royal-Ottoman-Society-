import { Text, type TextProps, type TextStyle } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { textVariants, type TextVariant } from '@/theme';

type Tone = 'default' | 'muted' | 'subtle' | 'primary' | 'gold' | 'danger' | 'success' | 'inverse';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  tone?: Tone;
  align?: TextStyle['textAlign'];
  color?: string;
}

export function AppText({ variant = 'body', tone = 'default', align, color, style, ...rest }: AppTextProps) {
  const { colors } = useTheme();

  const toneColor: Record<Tone, string> = {
    default: colors.text,
    muted: colors.textMuted,
    subtle: colors.textSubtle,
    primary: colors.primary,
    gold: colors.gold,
    danger: colors.danger,
    success: colors.success,
    inverse: colors.onPrimary,
  };

  return (
    <Text
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[textVariants[variant], { color: color ?? toneColor[tone], textAlign: align }, style]}
    />
  );
}
