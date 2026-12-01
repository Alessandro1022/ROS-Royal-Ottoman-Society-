import { useState } from 'react';

import { changePassword, deleteMyAccount } from '@/api/auth';
import { Button } from '@/components/ui/Button';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Section } from '@/components/ui/Section';
import { TextField } from '@/components/ui/TextField';
import { confirmAction } from '@/lib/dialogs';
import { errorKey } from '@/lib/errors';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';
import { isValidPassword } from '@/utils/validation';

export default function AccountScreen() {
  const { user, signOut } = useAuth();
  const { t } = useI18n();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const updatePassword = async () => {
    if (!isValidPassword(password)) {
      toast.show(t('auth.passwordTooShort'), 'error');
      return;
    }
    setSaving(true);
    try {
      await changePassword(password);
      setPassword('');
      toast.show(t('settings.passwordChanged'), 'success');
    } catch (error) {
      toast.show(t(errorKey(error)), 'error');
    } finally {
      setSaving(false);
    }
  };

  const performDelete = async () => {
    setDeleting(true);
    try {
      await deleteMyAccount();
      toast.show(t('settings.accountDeleted'), 'success');
      await signOut();
    } catch (error) {
      toast.show(t(errorKey(error)), 'error');
      setDeleting(false);
    }
  };

  // Två steg, så att ingen raderar sitt konto av misstag.
  const confirmDelete = () =>
    confirmAction({
      title: t('settings.deleteAccount'),
      message: t('settings.deleteAccountConfirm'),
      cancelLabel: t('common.cancel'),
      confirmLabel: t('common.next'),
      destructive: true,
      onConfirm: () =>
        confirmAction({
          title: t('settings.deleteAccountFinal'),
          cancelLabel: t('common.cancel'),
          confirmLabel: t('settings.deleteAccount'),
          destructive: true,
          onConfirm: () => void performDelete(),
        }),
    });

  return (
    <Screen scroll>
      <Section footer={user?.email ? t('settings.loggedInAs', { email: user.email }) : undefined}>
        <ListRow icon="mail-outline" title={user?.email ?? ''} divider={false} />
      </Section>

      <TextField
        label={t('settings.changePassword')}
        value={password}
        onChangeText={setPassword}
        placeholder={t('auth.newPassword')}
        secureToggle
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        hint={t('auth.passwordHint')}
      />
      <Button title={t('settings.changePassword')} variant="secondary" onPress={updatePassword} loading={saving} disabled={!password} />

      <Section>
        <ListRow icon="log-out-outline" title={t('auth.signOut')} onPress={() => void signOut()} />
        <ListRow icon="trash-outline" title={t('settings.deleteAccount')} onPress={confirmDelete} destructive disabled={deleting} divider={false} />
      </Section>
    </Screen>
  );
}
