import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Platform, StyleSheet, View } from 'react-native';

import { OttomanBackdrop } from '@/components/ottoman/OttomanBackdrop';
import { IconButton } from '@/components/ui/IconButton';
import { useInbox } from '@/hooks/useInbox';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets, spacing } from '@/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { isStaff } = useAuth();
  const router = useRouter();
  const { unread } = useInbox();

  return (
    <View style={styles.root}>
      {/* İznik-mönstret ligger bakom alla flikar, även bakom rubrikerna. */}
      <OttomanBackdrop />
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: 'transparent' },
          headerShadowVisible: false,
          headerTitleAlign: 'left',
          headerTitleStyle: { fontFamily: fontAssets.bodyBold, fontSize: 30, letterSpacing: -0.6, color: colors.text },
          headerTintColor: colors.primary,
          sceneStyle: { backgroundColor: 'transparent' },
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
          name="feed"
          options={{
            title: t('tabs.feed'),
            tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'newspaper' : 'newspaper-outline'} size={size} color={String(color)} />,
            headerRight: () => (
              <IconButton name="create-outline" label={t('feed.compose')} onPress={() => router.push('/compose-post')} style={styles.headerButton} />
            ),
          }}
        />
        <Tabs.Screen
          name="library"
          options={{
            title: t('tabs.library'),
            tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'book' : 'book-outline'} size={size} color={String(color)} />,
            headerRight: () =>
              isStaff ? (
                <IconButton name="create-outline" label={t('library.newArticle')} onPress={() => router.push('/edit-article')} style={styles.headerButton} />
              ) : null,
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  headerButton: {
    marginRight: spacing.sm,
  },
});
