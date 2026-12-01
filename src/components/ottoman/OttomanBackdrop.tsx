import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';

import { IznikPattern } from './IznikPattern';

/**
 * Appens bakgrund: İznik-mönstret på en ljus (eller mörk) bas, som runt
 * webbkolumnen. Kan stängas av under Profil → Tema · Språk.
 */
export const OttomanBackdrop = memo(function OttomanBackdrop() {
  const { colors, scheme, pattern } = useTheme();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: pattern ? colors.backdrop : colors.background }]}>
      {pattern ? <IznikPattern opacity={scheme === 'dark' ? 0.08 : 0.13} tile={96} /> : null}
    </View>
  );
});
