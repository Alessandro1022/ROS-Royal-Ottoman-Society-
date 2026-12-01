import { useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { createCommunityGroup } from '@/api/community';
import { Button } from '@/components/ui/Button';
import { ListRow } from '@/components/ui/ListRow';
import { Section } from '@/components/ui/Section';
import { EmptyState } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { queryClient, queryKeys } from '@/lib/queryClient';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';
import { spacing } from '@/theme';
import { LIMITS } from '@/utils/validation';

/**
 * Ny grupp i communityn (bara moderatorer/administratörer). Tips: lägg en
 * flagga i namnet, t.ex. "SWE 🇸🇪 – Royal Ottoman Society Sweden", så blir
 * flaggan gruppens bild.
 */
export default function NewCommunityGroupScreen() {
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { isStaff } = useAuth();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [adminsOnly, setAdminsOnly] = useState(false);
  const [autoJoin, setAutoJoin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isStaff) return <EmptyState title={t('errors.notAllowed')} icon="lock-closed-outline" />;

  const create = async () => {
    if (!title.trim()) {
      setError(t('group.nameRequired'));
      return;
    }
    setSaving(true);
    try {
      const id = await createCommunityGroup({ title: title.trim(), description: description.trim(), adminsOnly, autoJoin });
      haptics.success();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.community }),
        queryClient.invalidateQueries({ queryKey: queryKeys.inbox }),
      ]);
      toast.show(t('group.created'), 'success');
      router.dismiss();
      router.push(`/chat/${id}`);
    } catch (e) {
      toast.show(t(errorKey(e)), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]} keyboardShouldPersistTaps="handled">
        <TextField
          label={t('group.name')}
          value={title}
          onChangeText={(value) => {
            setTitle(value);
            setError(null);
          }}
          placeholder="SWE 🇸🇪 – Royal Ottoman Society Sweden"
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
        <Section footer={t('community.adminsOnlyHint')}>
          <ListRow
            icon="megaphone-outline"
            title={t('community.adminsOnly')}
            switchValue={adminsOnly}
            onSwitchChange={setAdminsOnly}
            divider={false}
          />
        </Section>
        <Section footer={t('community.autoJoinHint')}>
          <ListRow icon="people-outline" title={t('community.autoJoin')} switchValue={autoJoin} onSwitchChange={setAutoJoin} divider={false} />
        </Section>
        <Button title={t('group.create')} icon="add" onPress={() => void create()} loading={saving} />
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
});
