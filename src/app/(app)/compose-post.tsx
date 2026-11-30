import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { createPost } from '@/api/feed';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { TextField } from '@/components/ui/TextField';
import { AppError, errorKey } from '@/lib/errors';
import { newId } from '@/lib/ids';
import { pickImage, prepareImage, removeFiles, uploadImage, type PreparedImage } from '@/lib/media';
import { queryKeys } from '@/lib/queryClient';
import { BUCKETS } from '@/lib/supabase';
import { useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { radius, spacing } from '@/theme';
import { LIMITS } from '@/utils/validation';

export default function ComposePostScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { userId, profile } = useMe();
  const { t } = useI18n();
  const { colors } = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

  const [body, setBody] = useState('');
  const [image, setImage] = useState<PreparedImage | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const chooseImage = async (source: 'library' | 'camera') => {
    try {
      const asset = await pickImage(source);
      if (!asset) return;
      setPreparing(true);
      setImage(await prepareImage(asset.uri));
    } catch (e) {
      toast.show(t(e instanceof AppError ? e.key : errorKey(e)), 'error');
    } finally {
      setPreparing(false);
    }
  };

  const publish = async () => {
    if (!body.trim() && !image) {
      toast.show(t('feed.postEmpty'), 'info');
      return;
    }
    setPublishing(true);
    const id = newId();
    let uploadedPath: string | null = null;
    try {
      if (image) {
        uploadedPath = await uploadImage(BUCKETS.postMedia, userId, image.uri, id);
      }
      await createPost({
        id,
        body: body.trim(),
        image_path: uploadedPath,
        image_width: image?.width ?? null,
        image_height: image?.height ?? null,
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.feed });
      toast.show(t('feed.published'), 'success');
      router.back();
    } catch (e) {
      if (uploadedPath) await removeFiles(BUCKETS.postMedia, [uploadedPath]).catch(() => undefined);
      toast.show(t(errorKey(e)), 'error');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]} keyboardShouldPersistTaps="handled">
        <View style={styles.author}>
          <Avatar path={profile?.avatar_path} name={profile?.display_name} id={userId} size={44} ring />
          <AppText variant="subheading">{profile?.display_name}</AppText>
        </View>

        <TextField
          value={body}
          onChangeText={setBody}
          placeholder={t('feed.placeholder')}
          multiline
          maxLength={LIMITS.post}
          counter
          autoFocus
          style={styles.input}
        />

        {image ? (
          <View style={[styles.preview, { borderColor: colors.border }]}>
            <Image
              source={{ uri: image.uri }}
              style={{ width: '100%', aspectRatio: image.width / image.height, maxHeight: 420 }}
              contentFit="cover"
            />
            <IconButton name="close" label={t('feed.removeImage')} onPress={() => setImage(null)} filled style={styles.remove} size={18} />
          </View>
        ) : null}

        <View style={styles.tools}>
          <Button title={t('feed.addImage')} icon="image-outline" variant="secondary" size="sm" onPress={() => void chooseImage('library')} loading={preparing} fullWidth={false} />
          <Button title={t('chat.camera')} icon="camera-outline" variant="secondary" size="sm" onPress={() => void chooseImage('camera')} fullWidth={false} />
        </View>

        <Button title={t('feed.publish')} icon="paper-plane-outline" onPress={publish} loading={publishing} disabled={preparing || (!body.trim() && !image)} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  author: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  input: {
    minHeight: 140,
  },
  preview: {
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  remove: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
  },
  tools: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
