import NetInfo from '@react-native-community/netinfo';
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import { AppState, type AppStateStatus, Platform } from 'react-native';

import { isNetworkError } from './errors';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      retry: (failureCount, error) => isNetworkError(error) && failureCount < 3,
      refetchOnWindowFocus: true,
    },
    mutations: {
      retry: false,
    },
  },
});

// React Query vet inget om mobilnät eller app i bakgrunden – koppla in det.
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => {
    setOnline(state.isConnected !== false);
  }),
);

function onAppStateChange(status: AppStateStatus) {
  if (Platform.OS !== 'web') {
    focusManager.setFocused(status === 'active');
  }
}

AppState.addEventListener('change', onAppStateChange);

export const queryKeys = {
  me: (userId: string) => ['me', userId] as const,
  inbox: ['inbox'] as const,
  conversation: (id: string) => ['conversation', id] as const,
  members: (id: string) => ['members', id] as const,
  messages: (id: string) => ['messages', id] as const,
  message: (id: string) => ['message', id] as const,
  profile: (id: string) => ['profile', id] as const,
  presence: (id: string) => ['presence', id] as const,
  memberSearch: (query: string) => ['member-search', query] as const,
  blocks: ['blocks'] as const,
  feed: ['feed'] as const,
  post: (id: string) => ['post', id] as const,
  comments: (postId: string) => ['comments', postId] as const,
  signedUrl: (bucket: string, path: string) => ['signed-url', bucket, path] as const,
  publicSettings: ['public-settings'] as const,
  usernameAvailable: (username: string) => ['username-available', username] as const,
  adminStats: ['admin', 'stats'] as const,
  adminInvites: ['admin', 'invites'] as const,
  adminReports: (status: string) => ['admin', 'reports', status] as const,
  adminMembers: (query: string) => ['admin', 'members', query] as const,
  community: ['community'] as const,
  communityStats: ['community', 'stats'] as const,
  articles: (category: string, search: string) => ['articles', category, search] as const,
  article: (id: string) => ['article', id] as const,
  aiConversations: ['ai', 'conversations'] as const,
  aiMessages: (id: string) => ['ai', 'messages', id] as const,
  conversationSettings: (id: string) => ['conversation-settings', id] as const,
};
