import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { signIn } from '@/api/auth';
import { AuthScaffold } from '@/components/AuthScaffold';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/lib/errors';
import { useI18n } from '@/providers/I18nProvider';
import { isValidEmail } from '@/utils/validation';

export default function SignInScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      await signIn(email, password);
      // Navigeringen sker automatiskt när sessionen finns.
    } catch (e) {
      const message = (e as { message?: string })?.message?.toLowerCase() ?? '';
      if (message.includes('email not confirmed')) {
        router.push({ pathname: '/verify', params: { email: email.trim() } });
      } else {
        setError(t(errorKey(e)));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScaffold
      title={t('auth.signInTitle')}
      subtitle={t('auth.signInBody')}
      footer={
        <Link href="/sign-up" replace style={styles.link}>
          <AppText variant="label" tone="primary">
            {t('auth.noAccount')}
          </AppText>
        </Link>
      }
    >
      <TextField
        label={t('auth.email')}
        value={email}
        onChangeText={setEmail}
        icon="mail-outline"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="next"
      />
      <TextField
        label={t('auth.password')}
        value={password}
        onChangeText={setPassword}
        icon="lock-closed-outline"
        secureToggle
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
        error={error}
      />
      <Button title={t('auth.signIn')} onPress={submit} loading={loading} disabled={!email || !password} />
      <Link href={{ pathname: '/forgot-password', params: { email } }} style={styles.forgot}>
        <AppText variant="label" tone="muted" align="center">
          {t('auth.forgotPassword')}
        </AppText>
      </Link>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  link: {
    padding: 8,
  },
  forgot: {
    alignSelf: 'center',
    padding: 6,
  },
});
