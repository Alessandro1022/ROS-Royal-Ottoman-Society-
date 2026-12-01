import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

import { OttomanBackdrop } from '@/components/ottoman/OttomanBackdrop';
import { useTheme } from '@/providers/ThemeProvider';
import { layout, spacing } from '@/theme';

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  /**
   * backdrop (standard): osmanskt mönster bakom innehållet.
   * plain: enfärgad bakgrund.
   * transparent: för flikarna, där mönstret redan ligger bakom.
   */
  background?: 'backdrop' | 'plain' | 'transparent';
  edges?: Edge[];
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  keyboardShouldPersistTaps?: 'always' | 'handled' | 'never';
  refreshControl?: React.ComponentProps<typeof ScrollView>['refreshControl'];
}

/** Basyta för alla skärmar: bakgrund (med İznik-mönster), säkra marginaler och rullning. */
export function Screen({
  children,
  scroll = false,
  background = 'backdrop',
  edges = [],
  padded = true,
  style,
  contentStyle,
  keyboardShouldPersistTaps = 'handled',
  refreshControl,
}: ScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const safe: ViewStyle = {
    paddingTop: edges.includes('top') ? insets.top : 0,
    paddingBottom: edges.includes('bottom') ? insets.bottom : 0,
    paddingLeft: edges.includes('left') ? insets.left : 0,
    paddingRight: edges.includes('right') ? insets.right : 0,
  };

  const inner = [padded && styles.padded, styles.centered, contentStyle];

  return (
    <View style={[styles.root, { backgroundColor: background === 'plain' ? colors.background : 'transparent' }, safe, style]}>
      {background === 'backdrop' ? <OttomanBackdrop /> : null}
      {scroll ? (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps={keyboardShouldPersistTaps}
          keyboardDismissMode="interactive"
          refreshControl={refreshControl}
          contentContainerStyle={[inner, styles.scrollContent]}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.root, inner]}>{children}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  padded: {
    paddingHorizontal: spacing.lg,
  },
  centered: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
  },
  scrollContent: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.xl,
  },
});
