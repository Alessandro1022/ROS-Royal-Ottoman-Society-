import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { getOrCreateDirect } from '@/api/conversations';
import { fetchProfile } from '@/api/profiles';
import { OrnamentDivider } from '@/components/ottoman/OrnamentDivider';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { RoleBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Section } from '@/components/ui/Section';
import { EmptyState, LoadingView } from '@/components/ui/States';
import { useBlocks } from '@/hooks/useBlocks';
import { useLastSeen } from '@/hooks/usePresence';
import { confirmAction } from '@/lib/dialogs';
import { errorKey } from '@/lib/errors';
import { queryKeys } from '@/lib/queryClient';
import { useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';
import { spacing } from '@/theme';
import { formatDate, formatLastSeen, isOnline } from '@/utils/format';

export default function MemberScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { userId } = useMe();
  const { t, locale } = useI18n();
  const toast = useToast();
  const [opening, setOpening] = useState(false);

  const profile = useQuery({ queryKey: queryKeys.profile(id), queryFn: () => fetchProfile(id), enabled: !!id });
  const lastSeen = useLastSeen(id === userId ? null : id);
  const { blockedIds, block, unblock } = useBlocks(userId);

  if (profile.isPending) return <LoadingView />;
  const member = profile.data;
  if (!member) return <EmptyState title={t('members.notFound')} />;

  const isMe = member.id === userId;
  const blocked = blockedIds.has(member.id);
  const banned = !!member.banned_at;

  const message = async () => {
    setOpening(true);
    try {
      const conversationId = await getOrCreateDirect(member.id);
      router.push(`/chat/${conversationId}`);
    } catch (error) {
      toast.show(t(errorKey(error)), 'error');
    } finally {
      setOpening(false);
    }
  };

  const toggleBlock = () =>
    confirmAction({
      title: blocked ? t('common.unblock') : t('common.block'),
      message: blocked
        ? t('members.unblockConfirm', { name: member.display_name })
        : t('members.blockConfirm', { name: member.display_name }),
      cancelLabel: t('common.cancel'),
      confirmLabel: blocked ? t('common.unblock') : t('common.block'),
      destructive: true,
      onConfirm: () => {
        const mutation = blocked ? unblock : block;
        mutation.mutate(member.id, { onError: (error) => toast.show(t(errorKey(error)), 'error') });
      },
    });

  return (
    <Screen scroll pattern>
      <Stack.Screen options={{ title: member.display_name }} />
      <Card accent style={styles.card}>
        <Avatar path={member.avatar_path} name={member.display_name} id={member.id} size={110} ring online={isOnline(lastSeen.data)} />
        <View style={styles.identity}>
          <AppText variant="title" align="center">
            {member.display_name}
          </AppText>
          <AppText variant="label" tone="muted">
            @{member.username}
          </AppText>
          <View style={styles.badges}>
            {member.role !== 'member' ? <RoleBadge label={t(`common.role.${member.role}`)} /> : null}
            {banned ? <RoleBadge label={t('members.banned')} tone="danger" /> : null}
          </View>
          {lastSeen.data && !isMe ? (
            <AppText variant="caption" tone={isOnline(lastSeen.data) ? 'success' : 'subtle'}>
              {formatLastSeen(lastSeen.data, locale, t)}
            </AppText>
          ) : null}
        </View>
        {member.bio ? (
          <AppText variant="body" tone="muted" align="center">
            {member.bio}
          </AppText>
        ) : null}
        <OrnamentDivider style={styles.divider} />
        {member.created_at ? (
          <AppText variant="caption" tone="subtle">
            {t('members.memberSince', { date: formatDate(member.created_at, locale) })}
          </AppText>
        ) : null}
      </Card>

      {isMe ? (
        <Button title={t('profile.edit')} icon="create-outline" variant="secondary" onPress={() => router.push('/settings/edit-profile')} />
      ) : (
        <>
          {blocked ? (
            <AppText variant="label" tone="danger" align="center">
              {t('members.blocked')}
            </AppText>
          ) : !banned ? (
            <Button title={t('members.message')} icon="chatbubble-ellipses-outline" onPress={message} loading={opening} />
          ) : null}
          <Section>
            <ListRow icon="hand-left-outline" title={blocked ? t('common.unblock') : t('common.block')} onPress={toggleBlock} destructive={!blocked} />
            <ListRow
              icon="flag-outline"
              title={t('common.report')}
              onPress={() => router.push({ pathname: '/report', params: { type: 'user', id: member.id } })}
              destructive
              divider={false}
            />
          </Section>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xl,
  },
  identity: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  badges: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  divider: {
    width: 160,
  },
});
