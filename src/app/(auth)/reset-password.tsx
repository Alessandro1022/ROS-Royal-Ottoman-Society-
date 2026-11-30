import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { resetPasswordWithCode } from '@/api/auth';
import { AuthScaffold } from '@/components/AuthScaffold';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/lib/errors';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';
import { isValidPassword, normalizeOtp } from '@/utils/validation';

export default function ResetPasswordScreen() {
  const { email = '' } = useLocalSearchParams<{ email?: string }>();
  const { t } = useI18n();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!isValidPassword(password)) {
      setError(t('auth.passwordTooShort'));
      return;
    }
    setLoading(true);
    try {
      await resetPasswordWithCode(email, code, password);
      toast.show(t('auth.passwordUpdated'), 'success');
    } catch (e) {
      setError(t(errorKey(e) === 'errors.generic' ? 'auth.codeInvalid' : errorKey(e)));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScaffold title={t('auth.resetTitle')} subtitle={t('auth.resetBody')}>
      <TextField
        label={t('auth.code')}
        value={code}
        onChangeText={(v) => setCode(normalizeOtp(v))}
        icon="keypad-outline"
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={10}
      />
      <TextField
        label={t('auth.newPassword')}
        value={password}
        onChangeText={setPassword}
        icon="lock-closed-outline"
        secureToggle
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        hint={t('auth.passwordHint')}
        error={error}
        onSubmitEditing={submit}
      />
      <Button title={t('common.save')} onPress={submit} loading={loading} disabled={code.length < 6 || !password} />
    </AuthScaffold>
  );
}
