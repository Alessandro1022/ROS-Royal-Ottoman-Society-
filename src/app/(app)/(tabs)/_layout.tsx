import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import { Platform, StyleSheet } from 'react-native';

import { useInbox } from '@/hooks/useInbox';
import { useI18n } from '@/providers/I18nProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { fontAssets } from '@/theme';

/**
 * Flikarna. Varje flik ritar själv rubrik och bakgrund (TabScreen), och
 * bakgrunden är ogenomskinlig: i webbläsaren ligger flikar man redan besökt
 * kvar under den aktiva och får aldrig synas igenom.
 * Profilen öppnas från den egna bilden uppe till höger i varje flik.
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { unread } = useInbox();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.backdrop },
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
        }}
      />
      <Tabs.Screen
        name="library"
        options={{
          title: t('tabs.library'),
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'book' : 'book-outline'} size={size} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="ai"
        options={{
          title: t('tabs.ai'),
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'sparkles' : 'sparkles-outline'} size={size} color={String(color)} />,
        }}
      />
    </Tabs>
  );
}
