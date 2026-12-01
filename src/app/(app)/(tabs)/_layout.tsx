import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Platform, StyleSheet } from 'react-native';

import { IconButton } from '@/components/ui/IconButton';
import { useInbox } from '@/hooks/useInbox';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets, spacing } from '@/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const { unread } = useInbox();

  return (
    <Tabs
      screenOptions={{
        // Moderna stora rubriker utan kantlinjer, som i WhatsApp och iOS.
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTitleAlign: 'left',
        headerTitleStyle: { fontFamily: fontAssets.bodyBold, fontSize: 30, letterSpacing: -0.6, color: colors.text },
        headerTintColor: colors.primary,
        sceneStyle: { backgroundColor: colors.background },
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          // Webbläsaren saknar säkra marginaler, så etiketterna behöver egen luft.
          ...(Platform.OS === 'web' ? { height: 64, paddingTop: 4, paddingBottom: 6 } : null),
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSubtle,
        tabBarLabelStyle: { fontFamily: fontAssets.bodySemiBold, fontSize: 11 },
        tabBarBadgeStyle: { backgroundColor: colors.primary, color: colors.onPrimary, fontFamily: fontAssets.bodySemiBold, fontSize: 11 },
      }}
    >
      <Tabs.Screen
        name="chats"
        options={{
          title: t('tabs.chats'),
          tabBarBadge: unread > 0 ? (unread > 99 ? '99+' : unread) : undefined,
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'chatbubbles' : 'chatbubbles-outline'} size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="community"
        options={{
          title: t('tabs.community'),
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'globe' : 'globe-outline'} size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="kahvehane"
        options={{
          title: t('tabs.feed'),
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'cafe' : 'cafe-outline'} size={size} color={String(color)} />,
          headerRight: () => (
            <IconButton name="create-outline" label={t('feed.compose')} onPress={() => router.push('/compose-post')} style={styles.headerButton} />
          ),
        }}
      />
      <Tabs.Screen
        name="members"
        options={{
          title: t('tabs.members'),
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'people' : 'people-outline'} size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabs.profile'),
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'person-circle' : 'person-circle-outline'} size={size} color={String(color)} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerButton: {
    marginRight: spacing.sm,
  },
});
