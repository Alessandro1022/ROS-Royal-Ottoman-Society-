import { Alert, Platform } from 'react-native';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  /** Röd knapp för åtgärder som inte går att ångra. */
  destructive?: boolean;
  onConfirm: () => void;
}

type DialogListener = (options: ConfirmOptions) => void;

let webListener: DialogListener | null = null;

/** DialogHost registrerar sig här när webbversionen startar. */
export function setDialogListener(listener: DialogListener | null) {
  webListener = listener;
}

/**
 * Bekräftelsedialog före en åtgärd. Mobilen använder systemets Alert.
 * I webbläsaren gör Alert ingenting, så där visas en egen dialog i appens
 * stil (DialogHost) – med webbläsarens confirm() som reserv.
 */
export function confirmAction(options: ConfirmOptions) {
  if (Platform.OS === 'web') {
    if (webListener) {
      webListener(options);
    } else if (typeof window !== 'undefined' && window.confirm([options.title, options.message].filter(Boolean).join('\n\n'))) {
      options.onConfirm();
    }
    return;
  }

  Alert.alert(options.title, options.message, [
    { text: options.cancelLabel, style: 'cancel' },
    {
      text: options.confirmLabel,
      style: options.destructive ? 'destructive' : 'default',
      onPress: options.onConfirm,
    },
  ]);
}
