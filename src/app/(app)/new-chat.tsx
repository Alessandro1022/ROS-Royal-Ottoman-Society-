import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { getOrCreateDirect } from '@/api/conversations';
import { MemberPicker } from '@/components/members/MemberPicker';
import { AppText } from '@/components/ui/AppText';
import { ListRow } from '@/components/ui/ListRow';
import { errorKey } from '@/lib/errors';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { spacing } from '@/theme';
import type { MemberCard } from '@/types/models';

export default function NewChatScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const { colors } = useTheme();
  const toast = useToast();
  const [opening, setOpening] = useState<string | null>(null);

  const start = useCallback(
    async (member: MemberCard) => {
      if (opening) return;
      setOpening(member.id);
      try {
        const conversationId = await getOrCreateDirect(member.id);
        router.dismiss();
        router.push(`/chat/${conversationId}`);
      } catch (error) {
        toast.show(t(errorKey(error)), 'error');
      } finally {
        setOpening(null);
      }
    },
    [opening, router, t, toast],
  );

  return (
    <View style={styles.root}>
      <MemberPicker
        onSelect={start}
        header={
          <View>
            <View style={styles.groupRow}>
              <ListRow
                left={
                  <View style={[styles.groupIcon, { backgroundColor: colors.primary }]}>
                    <Ionicons name="people" size={22} color={colors.onPrimary} />
                  </View>
                }
                title={t('chats.newGroup')}
                onPress={() => router.replace('/new-group')}
                divider={false}
              />
            </View>
            <AppText variant="overline" tone="subtle" style={styles.overline}>
              {t('chats.chooseMember')}
            </AppText>
            {opening ? <ActivityIndicator color={colors.primary} /> : null}
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  groupRow: {
    marginTop: spacing.sm,
  },
  groupIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overline: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
  },
});
