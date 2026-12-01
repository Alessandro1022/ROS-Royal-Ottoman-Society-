import { useState } from 'react';

import { updateCommunitySettings } from '@/api/community';
import { ListRow } from '@/components/ui/ListRow';
import { Section } from '@/components/ui/Section';
import { useConversationSettings } from '@/hooks/useCommunity';
import { confirmAction } from '@/lib/dialogs';
import { errorKey } from '@/lib/errors';
import { queryClient, queryKeys } from '@/lib/queryClient';
import { useI18n } from '@/providers/I18nProvider';
import { useToast } from '@/providers/ToastProvider';
import type { ConversationSettings } from '@/types/models';

/** Personalens reglage: visa gruppen i Community, gör den till kanal, låt alla gå med. */
export function CommunitySettingsSection({ conversationId }: { conversationId: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const settings = useConversationSettings(conversationId);
  const [saving, setSaving] = useState(false);

  const current = settings.data;
  if (!current) return null;

  const save = async (next: ConversationSettings) => {
    const key = queryKeys.conversationSettings(conversationId);
    queryClient.setQueryData(key, next);
    setSaving(true);
    try {
      await updateCommunitySettings(conversationId, next);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.community }),
        queryClient.invalidateQueries({ queryKey: queryKeys.conversation(conversationId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.members(conversationId) }),
      ]);
    } catch (error) {
      toast.show(t(errorKey(error)), 'error');
      await queryClient.invalidateQueries({ queryKey: key });
    } finally {
      setSaving(false);
    }
  };

  const listed = current.is_public || current.auto_join;

  return (
    <Section title={t('community.settings')} footer={t('community.publicHint')}>
      <ListRow
        icon="globe-outline"
        title={t('community.public')}
        switchValue={listed}
        onSwitchChange={(value) => void save({ ...current, is_public: value, auto_join: value ? current.auto_join : false })}
        disabled={saving}
      />
      <ListRow
        icon="megaphone-outline"
        title={t('community.adminsOnly')}
        switchValue={current.admins_only}
        onSwitchChange={(value) => void save({ ...current, admins_only: value })}
        disabled={saving}
      />
      <ListRow
        icon="people-outline"
        title={t('community.autoJoin')}
        switchValue={current.auto_join}
        onSwitchChange={(value) => {
          if (!value) {
            void save({ ...current, auto_join: false });
            return;
          }
          // Lägger till alla medlemmar – fråga först.
          confirmAction({
            title: t('community.autoJoin'),
            message: t('community.autoJoinHint'),
            cancelLabel: t('common.cancel'),
            confirmLabel: t('common.ok'),
            onConfirm: () => void save({ ...current, auto_join: true, is_public: true }),
          });
        }}
        disabled={saving}
        divider={false}
      />
    </Section>
  );
}
