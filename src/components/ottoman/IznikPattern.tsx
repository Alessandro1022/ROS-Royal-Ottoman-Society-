import { memo, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Path, Pattern, Polygon, Rect } from 'react-native-svg';

import { useTheme } from '@/providers/ThemeProvider';

import { eightPointStar } from './StarMedallion';

interface IznikPatternProps {
  opacity?: number;
  tile?: number;
  color?: string;
}

/**
 * Diskret kakelmönster inspirerat av İznik: stjärnor, små tulpaner och
 * prickar i ett upprepat rutnät. Ligger som bakgrund bakom innehåll.
 */
export const IznikPattern = memo(function IznikPattern({ opacity = 0.07, tile = 72, color }: IznikPatternProps) {
  const { colors } = useTheme();
  const stroke = color ?? colors.pattern;
  const half = tile / 2;
  const patternId = `iznik-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={patternId} x={0} y={0} width={tile} height={tile} patternUnits="userSpaceOnUse">
            <Polygon points={eightPointStar(half, half, tile * 0.22, tile * 0.16)} stroke={stroke} strokeWidth={1.2} fill="none" />
            <Circle cx={half} cy={half} r={tile * 0.04} fill={stroke} />
            <Path
              d={`M0 ${half} Q ${tile * 0.12} ${half - tile * 0.12} ${tile * 0.24} ${half} Q ${tile * 0.12} ${half + tile * 0.12} 0 ${half} Z`}
              stroke={stroke}
              strokeWidth={1}
              fill="none"
            />
            <Path
              d={`M${tile} ${half} Q ${tile * 0.88} ${half - tile * 0.12} ${tile * 0.76} ${half} Q ${tile * 0.88} ${half + tile * 0.12} ${tile} ${half} Z`}
              stroke={stroke}
              strokeWidth={1}
              fill="none"
            />
            <Path
              d={`M${half} 0 C ${half + tile * 0.06} ${tile * 0.06} ${half + tile * 0.06} ${tile * 0.14} ${half} ${tile * 0.2} C ${half - tile * 0.06} ${tile * 0.14} ${half - tile * 0.06} ${tile * 0.06} ${half} 0 Z`}
              fill={stroke}
              opacity={0.8}
            />
            <Circle cx={0} cy={0} r={tile * 0.03} fill={stroke} />
            <Circle cx={tile} cy={0} r={tile * 0.03} fill={stroke} />
            <Circle cx={0} cy={tile} r={tile * 0.03} fill={stroke} />
            <Circle cx={tile} cy={tile} r={tile * 0.03} fill={stroke} />
          </Pattern>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${patternId})`} />
      </Svg>
    </View>
  );
});
