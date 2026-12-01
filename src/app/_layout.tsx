// Importera bara de vikter som används, så att appen inte bär med alla typsnittsfiler.
import { CormorantGaramond_500Medium_Italic } from '@expo-google-fonts/cormorant-garamond/500Medium_Italic';
import { CormorantGaramond_600SemiBold } from '@expo-google-fonts/cormorant-garamond/600SemiBold';
import { CormorantGaramond_700Bold } from '@expo-google-fonts/cormorant-garamond/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { ConfigMissing } from '@/components/ConfigMissing';
import { DialogHost } from '@/components/ui/DialogHost';
import { WebFrame } from '@/components/WebFrame';
import { env } from '@/lib/env';
import { hideSplash } from '@/lib/splash';
import { useNavigationTheme, useStackScreenOptions } from '@/navigation/screenOptions';
import { AppProviders } from '@/providers/AppProviders';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';

export { ErrorBoundary } from '@/components/AppErrorBoundary';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    CormorantGaramond_500Medium_Italic,
    CormorantGaramond_600SemiBold,
    CormorantGaramond_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  if (!fontsLoaded && !fontError) return null;

  return (
    <AppProviders>
      <WebFrame>
        <RootNavigator />
      </WebFrame>
      <DialogHost />
    </AppProviders>
  );
}

function RootNavigator() {
  const { session, initializing } = useAuth();
  const { scheme } = useTheme();
  const { t } = useI18n();
  const navigationTheme = useNavigationTheme();
  const stackOptions = useStackScreenOptions();

  useEffect(() => {
    if (!initializing) hideSplash();
  }, [initializing]);

  if (!env.isConfigured) {
    return <ConfigMissing />;
  }
  if (initializing) return null;

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ ...stackOptions, headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="guidelines" options={{ headerShown: true, title: t('guidelines.title'), presentation: 'modal' }} />
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Screen name="+not-found" options={{ headerShown: true, title: t('notFound.title') }} />
      </Stack>
    </NavigationThemeProvider>
  );
}
