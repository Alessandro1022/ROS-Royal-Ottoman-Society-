import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { resendSignupCode, verifySignupCode } from '@/api/auth';
import { AuthScaffold } from '@/components/AuthScaffold';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/lib/errors';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';
import { normalizeOtp } from '@/utils/validation';

export default function VerifyScreen() {
  const { email = '' } = useLocalSearchParams<{ email?: string }>();
  const { t } = useI18n();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const verify = async () => {
    setError(null);
    setLoading(true);
    try {
      await verifySignupCode(email, code);
    } catch (e) {
      setError(t(errorKey(e) === 'errors.generic' ? 'auth.codeInvalid' : errorKey(e)));
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setResending(true);
    try {
      await resendSignupCode(email);
      toast.show(t('auth.codeResent'), 'success');
    } catch (e) {
      toast.show(t(errorKey(e)), 'error');
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthScaffold title={t('auth.verifyTitle')} subtitle={t('auth.verifyBody', { email })}>
      <TextField
        label={t('auth.code')}
        value={code}
        onChangeText={(v) => setCode(normalizeOtp(v))}
        icon="keypad-outline"
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={10}
        error={error}
        onSubmitEditing={verify}
      />
      <Button title={t('auth.verify')} onPress={verify} loading={loading} disabled={code.length < 6} />
      <Button title={t('auth.resendCode')} variant="ghost" onPress={resend} loading={resending} />
    </AuthScaffold>
  );
}
