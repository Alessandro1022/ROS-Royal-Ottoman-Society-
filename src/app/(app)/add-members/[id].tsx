import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addGroupMembers } from '@/api/conversations';
import { MemberPicker } from '@/components/members/MemberPicker';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useMembers } from '@/hooks/useConversation';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/queryClient';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { spacing } from '@/theme';
import type { MemberCard } from '@/types/models';

export default function AddMembersScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useI18n();
  const { colors } = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const members = useMembers(id);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  const existing = useMemo(() => new Set((members.data ?? []).map((m) => m.user_id)), [members.data]);

  const toggle = useCallback((member: MemberCard) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(member.id)) next.delete(member.id);
      else next.add(member.id);
      return next;
    });
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      await addGroupMembers(id, [...selected]);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.members(id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.conversation(id) }),
      ]);
      router.back();
    } catch (error) {
      toast.show(t(errorKey(error)), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <MemberPicker multiple selectedIds={selected} excludeIds={existing} onSelect={toggle} />
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md, backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <AppText variant="label" tone="muted">
          {t('group.selectedCount', { count: selected.size })}
        </AppText>
        <Button title={t('group.addMembers')} onPress={save} loading={saving} disabled={selected.size === 0} fullWidth={false} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
