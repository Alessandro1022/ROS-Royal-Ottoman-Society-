import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/providers/ThemeProvider';

interface ArchFrameProps {
  width: number;
  height: number;
  children?: ReactNode;
}

/**
 * Spetsbåge (som i Topkapıs portaler) med dubbel guldkontur.
 * Innehållet placeras centrerat i bågen.
 */
export function ArchFrame({ width, height, children }: ArchFrameProps) {
  const { colors } = useTheme();
  const w = width;
  const h = height;
  const shoulder = h * 0.42;
  const inset = 10;

  const outer = `M2 ${h} L2 ${shoulder} C2 ${shoulder * 0.45} ${w * 0.28} ${h * 0.12} ${w / 2} 2 C${w * 0.72} ${h * 0.12} ${w - 2} ${shoulder * 0.45} ${w - 2} ${shoulder} L${w - 2} ${h}`;
  const inner = `M${inset} ${h} L${inset} ${shoulder + inset * 0.4} C${inset} ${shoulder * 0.5 + inset} ${w * 0.3} ${h * 0.14 + inset} ${w / 2} ${inset + 4} C${w * 0.7} ${h * 0.14 + inset} ${w - inset} ${shoulder * 0.5 + inset} ${w - inset} ${shoulder + inset * 0.4} L${w - inset} ${h}`;

  return (
    <View style={{ width, height }}>
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Path d={outer} fill={colors.surfaceAlt} stroke={colors.gold} strokeWidth={2} />
        <Path d={inner} fill="none" stroke={colors.gold} strokeWidth={1} opacity={0.6} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.content, { paddingTop: h * 0.18 }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
