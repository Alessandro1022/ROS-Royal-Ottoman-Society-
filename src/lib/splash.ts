import * as SplashScreen from 'expo-splash-screen';
import { Platform } from 'react-native';

/**
 * Döljer startskärmen när appen är redo: systemets splash i mobilen och
 * laddningsskärmen från public/index.html i webben.
 */
export function hideSplash() {
  void SplashScreen.hideAsync().catch(() => undefined);

  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const boot = document.getElementById('ros-boot');
  if (!boot) return;
  boot.classList.add('ros-boot--hidden');
  setTimeout(() => boot.remove(), 400);
}
