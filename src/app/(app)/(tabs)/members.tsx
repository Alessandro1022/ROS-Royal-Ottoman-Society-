import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';

import { MemberPicker } from '@/components/members/MemberPicker';
import type { MemberCard } from '@/types/models';

export default function MembersScreen() {
  const router = useRouter();
  const open = useCallback((member: MemberCard) => router.push(`/member/${member.id}`), [router]);

  return (
    <View style={{ flex: 1 }}>
      <MemberPicker onSelect={open} />
    </View>
  );
}
