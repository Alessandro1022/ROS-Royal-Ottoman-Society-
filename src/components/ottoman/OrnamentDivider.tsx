import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Polygon } from 'react-native-svg';

import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';

import { eightPointStar } from './StarMedallion';

interface OrnamentDividerProps {
  style?: ViewStyle;
  color?: string;
}

/** Linje – stjärna – linje. Används som avdelare i rubriker och listor. */
export function OrnamentDivider({ style, color }: OrnamentDividerProps) {
  const { colors } = useTheme();
  const tint = color ?? colors.gold;

  return (
    <View style={[styles.row, style]}>
      <View style={[styles.line, { backgroundColor: tint }]} />
      <Svg width={36} height={14} viewBox="0 0 36 14">
        <Circle cx={4} cy={7} r={1.6} fill={tint} />
        <Polygon points={eightPointStar(18, 7, 6.5, 4.4)} fill={tint} />
        <Circle cx={32} cy={7} r={1.6} fill={tint} />
      </Svg>
      <View style={[styles.line, { backgroundColor: tint }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  line: {
    flex: 1,
    height: StyleSheet.hairlineWidth * 2,
    opacity: 0.6,
  },
});
