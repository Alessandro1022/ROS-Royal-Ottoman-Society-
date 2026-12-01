import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { reportError } from '@/lib/logger';
import { hideSplash } from '@/lib/splash';
import { lightPalette } from '@/theme';

/**
 * Sista skyddsnätet om en skärm kraschar. Använder inga providers, eftersom
 * felet kan ha uppstått i dem.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportError('boundary', error);
    // Annars kan startskärmen ligga kvar över felmeddelandet.
    hideSplash();
  }, [error]);

  return (
    <View style={styles.root}>
      <Text style={styles.title}>Something went wrong</Text>
      <Text style={styles.body}>{__DEV__ ? error.message : 'Please try again.'}</Text>
      <Pressable onPress={retry} style={styles.button} accessibilityRole="button">
        <Text style={styles.buttonText}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
    backgroundColor: lightPalette.background,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: lightPalette.text,
    textAlign: 'center',
  },
  body: {
    fontSize: 15,
    color: lightPalette.textMuted,
    textAlign: 'center',
  },
  button: {
    marginTop: 12,
    backgroundColor: lightPalette.primary,
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  buttonText: {
    color: lightPalette.onPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
});
