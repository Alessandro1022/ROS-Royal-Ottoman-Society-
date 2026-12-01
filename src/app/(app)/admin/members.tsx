import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { adminSearchMembers, setUserBanned, setUserRole } from '@/api/admin';
import { MemberRow } from '@/components/members/MemberRow';
import { RoleBadge } from '@/components/ui/Badge';
import { Sheet, SheetAction } from '@/components/ui/Sheet';
import { EmptyState } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { confirmAction } from '@/lib/dialogs';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/queryClient';
import { useAuth, useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { spacing } from '@/theme';
import type { AdminMember, Role } from '@/types/models';
import { afterSheetClose } from '@/lib/ui';

const ROLES: Role[] = ['member', 'moderator', 'admin'];

export default function AdminMembersScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { userId } = useMe();
  const { isAdmin } = useAuth();
  const { t } = useI18n();
  const { colors } = useTheme();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<AdminMember | null>(null);
  const debounced = useDebouncedValue(query.trim().replace(/^@/, ''), 300);

  const members = useQuery({
    queryKey: queryKeys.adminMembers(debounced),
    queryFn: () => adminSearchMembers(debounced),
    placeholderData: (previous) => previous,
  });

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'members'] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.adminStats }),
    ]);

  const run = async (action: () => Promise<void>, success?: string) => {
    setSelected(null);
    try {
      await action();
      await refresh();
      if (success) toast.show(success, 'success');
    } catch (error) {
      toast.show(t(errorKey(error)), 'error');
    }
  };

  const toggleBan = (member: AdminMember) => {
    const banned = !!member.banned_at;
    setSelected(null);
    afterSheetClose(() =>
      confirmAction({
        title: banned ? t('admin.unbanUser') : t('admin.banUser'),
        message: banned ? undefined : t('admin.banConfirm', { name: member.display_name }),
        cancelLabel: t('common.cancel'),
        confirmLabel: banned ? t('admin.unbanUser') : t('admin.banUser'),
        destructive: true,
        onConfirm: () => void run(() => setUserBanned(member.id, !banned)),
      }),
    );
  };

  return (
    <View style={styles.root}>
      <FlatList
        data={members.data ?? []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <MemberRow
            member={item}
            onPress={() => setSelected(item)}
            badge={
              item.banned_at ? (
                <RoleBadge label={t('members.banned')} tone="danger" />
              ) : item.role !== 'member' ? (
                <RoleBadge label={t(`common.role.${item.role}`)} />
              ) : undefined
            }
          />
        )}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={
          <View style={styles.search}>
            <TextField value={query} onChangeText={setQuery} placeholder={t('members.searchPlaceholder')} icon="search" autoCapitalize="none" autoCorrect={false} />
          </View>
        }
        ListEmptyComponent={members.isPending ? <ActivityIndicator color={colors.primary} style={styles.loader} /> : <EmptyState title={t('members.empty')} icon="people-outline" />}
      />

      <Sheet visible={!!selected} onClose={() => setSelected(null)} title={selected?.display_name}>
        {selected ? (
          <>
            <SheetAction
              icon="person-outline"
              label={t('conversation.viewProfile')}
              onPress={() => {
                const id = selected.id;
                setSelected(null);
                router.push(`/member/${id}`);
              }}
            />
            {isAdmin && selected.id !== userId
              ? ROLES.filter((role) => role !== selected.role).map((role) => (
                  <SheetAction
                    key={role}
                    icon="shield-half-outline"
                    label={`${t('admin.setRole')}: ${t(`common.role.${role}`)}`}
                    onPress={() => void run(() => setUserRole(selected.id, role), t('admin.roleUpdated'))}
                  />
                ))
              : null}
            {selected.id !== userId && (isAdmin || selected.role === 'member') ? (
              <SheetAction
                icon={selected.banned_at ? 'lock-open-outline' : 'ban-outline'}
                label={selected.banned_at ? t('admin.unbanUser') : t('admin.banUser')}
                destructive={!selected.banned_at}
                onPress={() => toggleBan(selected)}
              />
            ) : null}
          </>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  search: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  loader: {
    marginVertical: spacing.xl,
  },
});
