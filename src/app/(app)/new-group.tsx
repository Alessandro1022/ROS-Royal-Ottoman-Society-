import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { createGroup, updateGroup } from '@/api/conversations';
import { MemberPicker } from '@/components/members/MemberPicker';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { AppError, errorKey } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { pickImage, prepareImage, uploadImage } from '@/lib/media';
import { queryKeys } from '@/lib/queryClient';
import { BUCKETS } from '@/lib/supabase';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { radius, spacing } from '@/theme';
import type { MemberCard } from '@/types/models';
import { LIMITS } from '@/utils/validation';

export default function NewGroupScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useI18n();
  const { colors } = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

  const [step, setStep] = useState<'members' | 'details'>('members');
  const [selected, setSelected] = useState<Map<string, MemberCard>>(new Map());
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = useCallback((member: MemberCard) => {
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(member.id)) next.delete(member.id);
      else next.set(member.id, member);
      return next;
    });
  }, []);

  const choosePhoto = async () => {
    try {
      const asset = await pickImage('library', { square: true });
      if (asset) setPhoto(asset.uri);
    } catch (e) {
      toast.show(t(e instanceof AppError ? e.key : errorKey(e)), 'error');
    }
  };

  const create = async () => {
    if (!title.trim()) {
      setError(t('group.nameRequired'));
      return;
    }
    setSaving(true);
    try {
      const conversationId = await createGroup(title.trim(), [...selected.keys()], description.trim());
      if (photo) {
        try {
          const prepared = await prepareImage(photo, 512, 0.8);
          const path = await uploadImage(BUCKETS.avatars, `groups/${conversationId}`, prepared.uri);
          await updateGroup(conversationId, title.trim(), description.trim(), path);
        } catch (photoError) {
          logger.warn('group', 'Gruppbilden kunde inte sparas', photoError);
        }
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.inbox });
      toast.show(t('group.created'), 'success');
      router.dismiss();
      router.push(`/chat/${conversationId}`);
    } catch (e) {
      toast.show(t(errorKey(e)), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (step === 'members') {
    return (
      <View style={styles.root}>
        <MemberPicker
          multiple
          selectedIds={new Set(selected.keys())}
          onSelect={toggle}
          header={
            selected.size > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {[...selected.values()].map((member) => (
                  <Pressable key={member.id} onPress={() => toggle(member)} style={styles.chip} accessibilityLabel={member.display_name}>
                    <Avatar path={member.avatar_path} name={member.display_name} id={member.id} size={44} />
                    <AppText variant="caption" numberOfLines={1} style={styles.chipName}>
                      {member.display_name.split(' ')[0]}
                    </AppText>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null
          }
        />
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md, backgroundColor: colors.surface, borderTopColor: colors.border }]}>
          <AppText variant="label" tone="muted">
            {t('group.selectedCount', { count: selected.size })}
          </AppText>
          <Button title={t('common.next')} onPress={() => setStep('details')} fullWidth={false} icon="arrow-forward" />
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <ScrollView contentContainerStyle={[styles.details, { paddingBottom: insets.bottom + spacing.xl }]} keyboardShouldPersistTaps="handled">
        <Pressable onPress={choosePhoto} style={[styles.photo, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]} accessibilityRole="button" accessibilityLabel={t('group.changePhoto')}>
          {photo ? (
            <Image source={{ uri: photo }} style={styles.photoImage} contentFit="cover" />
          ) : (
            <AppText variant="caption" tone="muted" align="center">
              {t('group.changePhoto')}
            </AppText>
          )}
        </Pressable>
        <TextField
          label={t('group.name')}
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            setError(null);
          }}
          maxLength={LIMITS.groupTitle}
          error={error}
          autoFocus
        />
        <TextField
          label={`${t('group.description')} (${t('common.optional')})`}
          value={description}
          onChangeText={setDescription}
          maxLength={LIMITS.groupDescription}
          multiline
          counter
        />
        <AppText variant="caption" tone="muted">
          {t('group.selectedCount', { count: selected.size })}
        </AppText>
        <Button title={t('group.create')} onPress={create} loading={saving} icon="people" />
        <Button title={t('group.selectMembers')} variant="ghost" onPress={() => setStep('members')} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  chips: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  chip: {
    alignItems: 'center',
    width: 60,
    gap: 4,
  },
  chipName: {
    maxWidth: 60,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  details: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  photo: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 1.5,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  photoImage: {
    width: 112,
    height: 112,
    borderRadius: radius.pill,
  },
});
