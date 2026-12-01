import { useEffect, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { IznikPattern } from '@/components/ottoman/IznikPattern';
import { useTheme } from '@/providers/ThemeProvider';
import { layout } from '@/theme';

/**
 * I webbläsaren visas appen som en centrerad kolumn med İznik-mönster runt
 * om, så att mobilgränssnittet inte dras ut över en bred datorskärm. På
 * smala skärmar fyller kolumnen hela bredden. I mobilappen gör den ingenting.
 */
export const WebFrame = Platform.OS === 'web' ? WebColumn : Passthrough;

function Passthrough({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

function WebColumn({ children }: { children: ReactNode }) {
  const { colors, scheme } = useTheme();
  const { width } = useWindowDimensions();
  const framed = width > layout.maxContentWidth + 48;

  // Webbläsarens statusfält och bakgrund följer appens tema (även när man valt tema själv).
  useEffect(() => {
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute('content', colors.background));
    document.body.style.backgroundColor = colors.background;
  }, [colors.background]);

  return (
    <View style={[styles.backdrop, { backgroundColor: scheme === 'dark' ? '#090D18' : colors.surfaceAlt }]}>
      {framed ? <IznikPattern opacity={scheme === 'dark' ? 0.1 : 0.12} tile={96} /> : null}
      <View
        style={[
          styles.column,
          { backgroundColor: colors.background },
          framed && styles.framed,
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: layout.maxContentWidth,
    overflow: 'hidden',
  },
  framed: {
    // Skugga i stället för kantlinje, så att kolumnen behåller exakt 640 px innehåll.
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 0 },
  },
});
