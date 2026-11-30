import Svg, { Circle, Polygon } from 'react-native-svg';

import { useTheme } from '@/providers/ThemeProvider';

/** Punkter för en åttauddig stjärna (två korsade kvadrater), ett klassiskt geometriskt motiv. */
export function eightPointStar(cx: number, cy: number, outer: number, inner: number): string {
  const points: string[] = [];
  for (let i = 0; i < 16; i++) {
    const angle = (Math.PI / 8) * i - Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    points.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }
  return points.join(' ');
}

interface StarMedallionProps {
  size?: number;
  color?: string;
  fill?: string;
}

export function StarMedallion({ size = 48, color, fill }: StarMedallionProps) {
  const { colors } = useTheme();
  const stroke = color ?? colors.gold;
  const inside = fill ?? 'transparent';

  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx={50} cy={50} r={46} stroke={stroke} strokeWidth={2} fill="none" opacity={0.55} />
      <Polygon points={eightPointStar(50, 50, 40, 30)} stroke={stroke} strokeWidth={2.4} fill={inside} />
      <Polygon points={eightPointStar(50, 50, 22, 16)} stroke={stroke} strokeWidth={1.6} fill="none" />
      <Circle cx={50} cy={50} r={5} fill={stroke} />
    </Svg>
  );
}
