import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/providers/ThemeProvider';

interface TulipMarkProps {
  size?: number;
  petal?: string;
  outline?: string;
  leaf?: string;
}

/** Den osmanska tulpanen (lale) – appens emblem. */
export function TulipMark({ size = 64, petal, outline, leaf }: TulipMarkProps) {
  const { colors } = useTheme();
  const petalColor = petal ?? colors.primary;
  const outlineColor = outline ?? colors.gold;
  const leafColor = leaf ?? colors.turquoise;

  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityRole="image">
      <Path d="M50 60 C50 72 49 82 50 94" stroke={outlineColor} strokeWidth={2.4} strokeLinecap="round" fill="none" />
      <Path d="M49.5 84 C40 80 31 72 29 60 C39 63 46 71 49.5 84 Z" fill={leafColor} stroke={outlineColor} strokeWidth={1.4} />
      <Path d="M50.5 78 C58 74 65 67 69 57 C61 59 54 66 50.5 78 Z" fill={leafColor} stroke={outlineColor} strokeWidth={1.4} />
      <Path d="M50 60 C36 56 27 44 29 24 C38 31 45 42 50 60 Z" fill={petalColor} stroke={outlineColor} strokeWidth={1.6} />
      <Path d="M50 60 C64 56 73 44 71 24 C62 31 55 42 50 60 Z" fill={petalColor} stroke={outlineColor} strokeWidth={1.6} />
      <Path d="M50 14 C59 25 61 41 50 60 C39 41 41 25 50 14 Z" fill={petalColor} stroke={outlineColor} strokeWidth={1.8} />
      <Path d="M50 22 C54 31 55 41 50 52" stroke={outlineColor} strokeWidth={1.1} strokeLinecap="round" fill="none" opacity={0.8} />
    </Svg>
  );
}
