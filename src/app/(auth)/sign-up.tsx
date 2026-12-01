import { useQuery } from '@tanstack/react-query';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { fetchPublicSettings, isInviteCodeValid, isUsernameAvailable, signUp } from '@/api/auth';
import { AuthScaffold } from '@/components/AuthScaffold';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { TextField } from '@/components/ui/TextField';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/queryClient';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { spacing } from '@/theme';
import {
  isValidEmail,
  isValidPassword,
  isValidUsername,
  LIMITS,
  normalizeInviteCode,
  normalizeUsername,
} from '@/utils/validation';

type FieldErrors = Partial<Record<'name' | 'username' | 'email' | 'password' | 'invite' | 'terms' | 'form', string>>;

export default function SignUpScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [invite, setInvite] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  const settings = useQuery({ queryKey: queryKeys.publicSettings, queryFn: fetchPublicSettings, staleTime: 60_000 });
  const requireInvite = settings.data?.require_invite ?? false;
  const signupsClosed = settings.data?.allow_signups === false;

  const debouncedUsername = useDebouncedValue(username, 400);
  const availability = useQuery({
    queryKey: queryKeys.usernameAvailable(debouncedUsername),
    queryFn: () => isUsernameAvailable(debouncedUsername),
    enabled: isValidUsername(debouncedUsername),
    staleTime: 30_000,
  });

  const usernameFeedback = (() => {
    if (!username) return { hint: t('auth.usernameHint') };
    if (!isValidUsername(username)) return { error: t('auth.usernameInvalid') };
    if (username !== debouncedUsername || availability.isFetching) return { hint: t('common.loading') };
    if (availability.data === false) return { error: t('auth.usernameTaken') };
    if (availability.data === true) return { success: t('auth.usernameAvailable') };
    return { hint: t('auth.usernameHint') };
  })();

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (!name.trim()) next.name = t('auth.nameRequired');
    if (!isValidUsername(username)) next.username = t('auth.usernameInvalid');
    else if (availability.data === false) next.username = t('auth.usernameTaken');
    if (!isValidEmail(email)) next.email = t('auth.emailInvalid');
    if (!isValidPassword(password)) next.password = t('auth.passwordTooShort');
    if (requireInvite && !invite) next.invite = t('auth.inviteRequired');
    if (!accepted) next.terms = t('auth.termsRequired');
    return next;
  };

  const submit = async () => {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setLoading(true);
    try {
      if (requireInvite && !(await isInviteCodeValid(invite))) {
        setErrors({ invite: t('auth.inviteInvalid') });
        return;
      }
      if (!(await isUsernameAvailable(username))) {
        setErrors({ username: t('auth.usernameTaken') });
        return;
      }
      const active = await signUp({ email, password, username, displayName: name, inviteCode: invite || undefined });
      if (!active) {
        router.replace({ pathname: '/verify', params: { email: email.trim() } });
      }
    } catch (e) {
      setErrors({ form: t(errorKey(e)) });
    } finally {
      setLoading(false);
    }
  };

  if (settings.isPending) {
    return (
      <AuthScaffold title={t('auth.signUpTitle')}>
        <ActivityIndicator color={colors.primary} />
      </AuthScaffold>
    );
  }

  if (signupsClosed) {
    return (
      <AuthScaffold title={t('auth.signUpTitle')} subtitle={t('auth.signupsClosed')}>
        <Button title={t('auth.signIn')} onPress={() => router.replace('/sign-in')} />
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold
      title={t('auth.signUpTitle')}
      subtitle={t('auth.signUpBody')}
      footer={
        <Link href="/sign-in" replace style={styles.link}>
          <AppText variant="label" tone="primary">
            {t('auth.haveAccount')}
          </AppText>
        </Link>
      }
    >
      <TextField
        label={t('auth.displayName')}
        value={name}
        onChangeText={setName}
        icon="person-outline"
        autoComplete="name"
        textContentType="name"
        maxLength={LIMITS.displayName}
        error={errors.name}
      />
      <TextField
        label={t('auth.username')}
        value={username}
        onChangeText={(v) => setUsername(normalizeUsername(v))}
        icon="at-outline"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username-new"
        textContentType="username"
        maxLength={24}
        error={errors.username ?? usernameFeedback.error}
        success={usernameFeedback.success}
        hint={usernameFeedback.hint}
      />
      <TextField
        label={t('auth.email')}
        value={email}
        onChangeText={setEmail}
        icon="mail-outline"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        error={errors.email}
      />
      <TextField
        label={t('auth.password')}
        value={password}
        onChangeText={setPassword}
        icon="lock-closed-outline"
        secureToggle
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        hint={t('auth.passwordHint')}
        error={errors.password}
      />
      {requireInvite ? (
        <TextField
          label={t('auth.inviteCode')}
          value={invite}
          onChangeText={(v) => setInvite(normalizeInviteCode(v))}
          icon="key-outline"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={16}
          error={errors.invite}
        />
      ) : null}

      <View style={styles.terms}>
        <Checkbox checked={accepted} onChange={setAccepted} accessibilityLabel={t('auth.acceptTerms')}>
          <AppText variant="label">{t('auth.acceptTerms')}</AppText>
        </Checkbox>
        <Link href="/guidelines" style={styles.guidelines}>
          <AppText variant="caption" tone="primary">
            {t('auth.viewGuidelines')}
          </AppText>
        </Link>
        {errors.terms ? (
          <AppText variant="caption" tone="danger">
            {errors.terms}
          </AppText>
        ) : null}
      </View>

      {errors.form ? (
        <AppText variant="label" tone="danger" align="center">
          {errors.form}
        </AppText>
      ) : null}

      <Button title={t('auth.signUp')} onPress={submit} loading={loading} />
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  link: {
    padding: 8,
  },
  terms: {
    gap: spacing.xs,
  },
  guidelines: {
    marginLeft: 36,
    paddingVertical: 2,
  },
});
