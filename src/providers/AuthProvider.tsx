import type { Session, User } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { fetchMyProfile } from '@/api/profiles';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { unregisterPush } from '@/lib/notifications';
import { queryKeys } from '@/lib/queryClient';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/types/models';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  initializing: boolean;
  profileLoading: boolean;
  isStaff: boolean;
  isAdmin: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(env.isConfigured);

  useEffect(() => {
    if (!env.isConfigured) return;

    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .catch((error) => logger.warn('auth', 'Kunde inte läsa sessionen', error))
      .finally(() => setInitializing(false));

    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (next?.access_token) {
        void supabase.realtime.setAuth(next.access_token);
      }
    });

    return () => data.subscription.unsubscribe();
  }, []);

  // Förnya token bara när appen är aktiv (Supabase rekommendation för mobil).
  useEffect(() => {
    if (!env.isConfigured) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    return () => sub.remove();
  }, []);

  const userId = session?.user.id;

  const profileQuery = useQuery({
    queryKey: queryKeys.me(userId ?? 'anon'),
    queryFn: () => fetchMyProfile(userId!),
    enabled: !!userId,
    staleTime: 60_000,
  });

  const refreshProfile = useCallback(async () => {
    if (userId) await queryClient.invalidateQueries({ queryKey: queryKeys.me(userId) });
  }, [queryClient, userId]);

  const signOut = useCallback(async () => {
    await unregisterPush();
    const { error } = await supabase.auth.signOut();
    if (error) logger.warn('auth', 'Utloggning misslyckades på servern', error);
    queryClient.clear();
  }, [queryClient]);

  const profile = profileQuery.data ?? null;

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      initializing,
      profileLoading: !!userId && profileQuery.isPending,
      isStaff: !!profile && (profile.role === 'admin' || profile.role === 'moderator') && !profile.banned_at,
      isAdmin: !!profile && profile.role === 'admin' && !profile.banned_at,
      refreshProfile,
      signOut,
    }),
    [session, profile, initializing, userId, profileQuery.isPending, refreshProfile, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth måste användas inom AuthProvider');
  return ctx;
}

/** För skärmar inom (app) där användaren alltid är inloggad. */
export function useMe(): { userId: string; profile: Profile | null } {
  const { user, profile } = useAuth();
  if (!user) throw new Error('useMe kräver en inloggad användare');
  return { userId: user.id, profile };
}
