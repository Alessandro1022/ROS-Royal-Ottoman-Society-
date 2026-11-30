import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { isUsernameAvailable } from '@/api/auth';
import { updateMyProfile } from '@/api/profiles';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { AppError, errorKey } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { pickImage, prepareImage, removeFiles, uploadImage } from '@/lib/media';
import { queryKeys } from '@/lib/queryClient';
import { BUCKETS } from '@/lib/supabase';
import { useAuth, useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';
import { spacing } from '@/theme';
import { isValidUsername, LIMITS, normalizeUsername } from '@/utils/validation';

export default function EditProfileScreen() {
  const router = useRouter();
  const { userId, profile } = useMe();
  const { refreshProfile } = useAuth();
  const { t } = useI18n();
  const toast = useToast();

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [avatarPath, setAvatarPath] = useState<string | null>(profile?.avatar_path ?? null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const usernameChanged = username !== profile?.username;
  const debouncedUsername = useDebouncedValue(username, 400);
  const availability = useQuery({
    queryKey: queryKeys.usernameAvailable(debouncedUsername),
    queryFn: () => isUsernameAvailable(debouncedUsername),
    enabled: usernameChanged && isValidUsername(debouncedUsername),
  });

  const usernameError = !isValidUsername(username)
    ? t('auth.usernameInvalid')
    : usernameChanged && availability.data === false
      ? t('auth.usernameTaken')
      : null;

  const changePhoto = async () => {
    try {
      const asset = await pickImage('library', { square: true });
      if (!asset) return;
      setUploading(true);
      const prepared = await prepareImage(asset.uri, 512, 0.8);
      setAvatarPath(await uploadImage(BUCKETS.avatars, userId, prepared.uri));
    } catch (e) {
      toast.show(t(e instanceof AppError ? e.key : errorKey(e)), 'error');
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (!displayName.trim() || usernameError) return;
    setSaving(true);
    try {
      await updateMyProfile(userId, {
        display_name: displayName.trim(),
        username,
        bio: bio.trim(),
        avatar_path: avatarPath,
      });
      if (profile?.avatar_path && profile.avatar_path !== avatarPath) {
        await removeFiles(BUCKETS.avatars, [profile.avatar_path]).catch((e) => logger.warn('profile', e));
      }
      await refreshProfile();
      toast.show(t('profile.saved'), 'success');
      router.back();
    } catch (e) {
      const key = errorKey(e);
      const duplicate = (e as { code?: string })?.code === '23505';
      toast.show(t(duplicate ? 'auth.usernameTaken' : key), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll>
      <View style={styles.photo}>
        <Pressable onPress={changePhoto} accessibilityRole="button" accessibilityLabel={t('profile.changePhoto')}>
          <Avatar path={avatarPath} name={displayName} id={userId} size={112} ring />
        </Pressable>
        <View style={styles.photoActions}>
          <Button title={t('profile.changePhoto')} variant="ghost" size="sm" onPress={changePhoto} loading={uploading} fullWidth={false} />
          {avatarPath ? (
            <Button title={t('profile.removePhoto')} variant="ghost" size="sm" onPress={() => setAvatarPath(null)} fullWidth={false} />
          ) : null}
        </View>
      </View>
      <TextField
        label={t('auth.displayName')}
        value={displayName}
        onChangeText={setDisplayName}
        maxLength={LIMITS.displayName}
        error={!displayName.trim() ? t('auth.nameRequired') : null}
      />
      <TextField
        label={t('auth.username')}
        value={username}
        onChangeText={(v) => setUsername(normalizeUsername(v))}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={24}
        icon="at-outline"
        error={usernameError}
        success={usernameChanged && availability.data === true ? t('auth.usernameAvailable') : null}
        hint={t('auth.usernameHint')}
      />
      <TextField
        label={t('profile.bio')}
        value={bio}
        onChangeText={setBio}
        placeholder={t('profile.bioPlaceholder')}
        multiline
        maxLength={LIMITS.bio}
        counter
      />
      <Button title={t('common.save')} onPress={save} loading={saving} disabled={uploading || !!usernameError || !displayName.trim()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  photo: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  photoActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
