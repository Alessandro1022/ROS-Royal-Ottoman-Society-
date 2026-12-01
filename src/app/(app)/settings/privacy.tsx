import { useRouter } from 'expo-router';
import { useState } from 'react';

import { updateMyProfile } from '@/api/profiles';
import { MemberRow } from '@/components/members/MemberRow';
import { AppText } from '@/components/ui/AppText';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Section } from '@/components/ui/Section';
import { useBlocks } from '@/hooks/useBlocks';
import { confirmAction } from '@/lib/dialogs';
import { errorKey } from '@/lib/errors';
import { useAuth, useMe } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';
import type { BlockedUser } from '@/types/models';

export default function PrivacyScreen() {
  const router = useRouter();
  const { userId, profile } = useMe();
  const { refreshProfile } = useAuth();
  const { t } = useI18n();
  const toast = useToast();
  const blocks = useBlocks(userId);
  const [showLastSeen, setShowLastSeen] = useState(profile?.show_last_seen ?? true);

  const toggleLastSeen = async (value: boolean) => {
    setShowLastSeen(value);
    try {
      await updateMyProfile(userId, { show_last_seen: value });
      await refreshProfile();
    } catch (error) {
      setShowLastSeen(!value);
      toast.show(t(errorKey(error)), 'error');
    }
  };

  const confirmUnblock = (entry: BlockedUser) => {
    const name = entry.profile?.display_name ?? '';
    confirmAction({
      title: t('common.unblock'),
      message: t('members.unblockConfirm', { name }),
      cancelLabel: t('common.cancel'),
      confirmLabel: t('common.unblock'),
      onConfirm: () => blocks.unblock.mutate(entry.blocked_id, { onError: (error) => toast.show(t(errorKey(error)), 'error') }),
    });
  };

  return (
    <Screen scroll>
      <Section footer={t('settings.showLastSeenHint')}>
        <ListRow
          icon="time-outline"
          title={t('settings.showLastSeen')}
          switchValue={showLastSeen}
          onSwitchChange={(value) => void toggleLastSeen(value)}
          divider={false}
        />
      </Section>

      <Section title={t('settings.blockedUsers')}>
        {(blocks.data ?? []).length === 0 ? (
          <ListRow title={t('settings.noBlocked')} divider={false} />
        ) : (
          (blocks.data ?? []).map((entry) =>
            entry.profile ? (
              <MemberRow
                key={entry.blocked_id}
                member={entry.profile}
                onPress={() => confirmUnblock(entry)}
                onLongPress={() => router.push(`/member/${entry.blocked_id}`)}
                subtitle={`@${entry.profile.username} · ${t('common.unblock')}`}
              />
            ) : null,
          )
        )}
      </Section>

      <AppText variant="caption" tone="subtle" align="center">
        {t('guidelines.enforcement')}
      </AppText>
    </Screen>
  );
}
