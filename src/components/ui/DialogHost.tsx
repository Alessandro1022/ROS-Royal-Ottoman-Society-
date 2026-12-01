import { useCallback, useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { StarMedallion } from '@/components/ottoman/StarMedallion';
import { setDialogListener, type ConfirmOptions } from '@/lib/dialogs';
import { useTheme } from '@/providers/ThemeProvider';
import { radius, spacing } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';

/**
 * Visar bekräftelsedialoger i webbversionen. Mobilen använder systemets
 * Alert, så där renderas ingenting.
 */
export const DialogHost = Platform.OS === 'web' ? WebDialogHost : NoDialogHost;

function NoDialogHost() {
  return null;
}

function WebDialogHost() {
  const { colors } = useTheme();
  // Innehållet ligger kvar medan dialogen tonar ut, så att texten inte blinkar bort.
  const [dialog, setDialog] = useState<ConfirmOptions | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setDialogListener((options) => {
      setDialog(options);
      setVisible(true);
    });
    return () => setDialogListener(null);
  }, []);

  const close = useCallback(() => setVisible(false), []);

  const confirm = useCallback(() => {
    setVisible(false);
    // Åtgärden får öppna en ny dialog direkt (t.ex. ett andra steg vid radering).
    dialog?.onConfirm();
  }, [dialog]);

  // Esc avbryter och Enter bekräftar, som i en vanlig webbdialog.
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        confirm();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [visible, close, confirm]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.root}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          onPress={close}
          accessibilityLabel={dialog?.cancelLabel}
        />
        <View role="alertdialog" aria-modal style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <StarMedallion size={30} />
          <AppText variant="heading" align="center">
            {dialog?.title}
          </AppText>
          {dialog?.message ? (
            <AppText variant="body" tone="muted" align="center">
              {dialog.message}
            </AppText>
          ) : null}
          <View style={styles.actions}>
            <Button title={dialog?.cancelLabel ?? ''} variant="secondary" fullWidth={false} style={styles.action} onPress={close} />
            <Button
              title={dialog?.confirmLabel ?? ''}
              variant={dialog?.destructive ? 'danger' : 'primary'}
              fullWidth={false}
              style={styles.action}
              onPress={confirm}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1.5,
    borderRadius: radius.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.xl,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
  },
  actions: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  action: {
    flex: 1,
  },
});
