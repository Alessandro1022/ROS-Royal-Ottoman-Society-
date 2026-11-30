import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { requestPasswordReset } from '@/api/auth';
import { AuthScaffold } from '@/components/AuthScaffold';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/lib/errors';
import { useI18n } from '@/providers/I18nProvider';
import { isValidEmail } from '@/utils/validation';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { t } = useI18n();
  const [email, setEmail] = useState(params.email ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!isValidEmail(email)) {
      setError(t('auth.emailInvalid'));
      return;
    }
    setLoading(true);
    try {
      await requestPasswordReset(email);
      router.replace({ pathname: '/reset-password', params: { email: email.trim() } });
    } catch (e) {
      setError(t(errorKey(e)));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScaffold title={t('auth.forgotTitle')} subtitle={t('auth.forgotBody')}>
      <TextField
        label={t('auth.email')}
        value={email}
        onChangeText={setEmail}
        icon="mail-outline"
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        error={error}
        onSubmitEditing={submit}
      />
      <Button title={t('auth.sendCode')} onPress={submit} loading={loading} />
      <Button title={t('common.cancel')} variant="ghost" onPress={() => router.back()} />
    </AuthScaffold>
  );
}
