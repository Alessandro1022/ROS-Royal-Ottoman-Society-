import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { updateGroup } from '@/api/conversations';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { LoadingView } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { useConversation } from '@/hooks/useConversation';
import { AppError, errorKey } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { pickImage, prepareImage, removeFiles, uploadImage } from '@/lib/media';
import { queryKeys } from '@/lib/queryClient';
import { BUCKETS } from '@/lib/supabase';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';
import { spacing } from '@/theme';
import { formatMemberCount } from '@/utils/format';
import { LIMITS } from '@/utils/validation';

export default function EditGroupScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t, locale } = useI18n();
  const toast = useToast();
  const conversation = useConversation(id);
  const info = conversation.data;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);

  // Fyll i formuläret när gruppen har laddats (en gång, så att en
  // bakgrundsuppdatering inte skriver över det man håller på att ändra).
  if (info && loadedId !== info.conversation_id) {
    setLoadedId(info.conversation_id);
    setTitle(info.title ?? '');
    setDescription(info.description ?? '');
    setAvatarPath(info.avatar_path);
  }

  if (!info) return <LoadingView />;

  const changePhoto = async () => {
    try {
      const asset = await pickImage('library', { square: true });
      if (!asset) return;
      setUploading(true);
      const prepared = await prepareImage(asset.uri, 512, 0.8);
      const path = await uploadImage(BUCKETS.avatars, `groups/${id}`, prepared.uri);
      setAvatarPath(path);
    } catch (e) {
      toast.show(t(e instanceof AppError ? e.key : errorKey(e)), 'error');
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (!title.trim()) return;
    setSaving(true);
    try {
      await updateGroup(id, title.trim(), description.trim(), avatarPath);
      if (info.avatar_path && info.avatar_path !== avatarPath) {
        await removeFiles(BUCKETS.avatars, [info.avatar_path]).catch((e) => logger.warn('group', e));
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.conversation(id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.inbox }),
      ]);
      router.back();
    } catch (e) {
      toast.show(t(errorKey(e)), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll>
      <View style={styles.photo}>
        <Pressable onPress={changePhoto} accessibilityRole="button" accessibilityLabel={t('group.changePhoto')}>
          <Avatar path={avatarPath} name={title} id={id} group size={112} ring />
        </Pressable>
        <Button title={t('group.changePhoto')} variant="ghost" size="sm" onPress={changePhoto} loading={uploading} fullWidth={false} />
      </View>
      <TextField label={t('group.name')} value={title} onChangeText={setTitle} maxLength={LIMITS.groupTitle} error={!title.trim() ? t('group.nameRequired') : null} />
      <TextField
        label={t('group.description')}
        value={description}
        onChangeText={setDescription}
        maxLength={LIMITS.groupDescription}
        multiline
        counter
      />
      <Button title={t('common.save')} onPress={save} loading={saving} disabled={!title.trim() || uploading} />
      <AppText variant="caption" tone="subtle" align="center">
        {formatMemberCount(info.member_count, locale, t)}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  photo: {
    alignItems: 'center',
    gap: spacing.sm,
  },
});
