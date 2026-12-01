import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { MemberPicker } from '@/components/members/MemberPicker';
import { OttomanBackdrop } from '@/components/ottoman/OttomanBackdrop';
import type { MemberCard } from '@/types/models';

export default function MembersScreen() {
  const router = useRouter();
  const open = useCallback((member: MemberCard) => router.push(`/member/${member.id}`), [router]);

  return (
    <View style={styles.root}>
      <OttomanBackdrop />
      <MemberPicker onSelect={open} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
