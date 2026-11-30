import { useRouter } from 'expo-router';

import { Screen } from '@/components/ui/Screen';
import { EmptyState } from '@/components/ui/States';
import { useI18n } from '@/providers/I18nProvider';

export default function NotFound() {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <Screen pattern>
      <EmptyState title={t('notFound.title')} actionLabel={t('notFound.link')} onAction={() => router.replace('/')} tulip />
    </Screen>
  );
}
