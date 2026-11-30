import { Platform } from 'react-native';

/**
 * Kör en åtgärd när en bottenpanel (Modal) hunnit stängas. iOS kan inte
 * visa en Alert eller systemets bildväljare medan en Modal animeras bort.
 */
export function afterSheetClose(action: () => void, delay = Platform.OS === 'ios' ? 380 : 0) {
  setTimeout(action, delay);
}
