import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { initSession, getSession, hasServerSession, getTokenClaims, type Mess, type SessionUser } from '../lib/session';
import { router } from 'expo-router';
import { getClient } from '../lib/supabase';
import { onSessionEnded } from '../lib/mmAuth';
import { login as doLogin, logout as doLogout, forgetDevice } from '../lib/auth';

export type ViewMode = 'auto' | 'member';

type AuthContextValue = {
  ready: boolean;
  user: SessionUser | null;
  mess: Mess | null;
  /** True when the signed-in user can access manager tools. */
  isManager: boolean;
  /** 'member' = a manager chose to browse the member UI. */
  viewMode: ViewMode;
  setViewMode: (m: ViewMode) => void;
  /** The area the router should land on right now. */
  area: 'manager' | 'member';
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Why the user was signed out (shown on the login screen), if any. */
  notice: string | null;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** How long launch waits for the role check before opening with the saved session. */
const ROLE_CHECK_MS = 4000;

const MANAGER_ROLES = ['manager', 'sub_manager'];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [mess, setMess] = useState<Mess | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('auto');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // the server refused to renew the sign-in (revoked, or unused for too long)
    const off = onSessionEnded(() => {
      void forgetDevice(); // the session itself is already cleared
      setNotice('Your session has ended — please sign in again.');
      setUser(null);
      setMess(null);
      setViewMode('auto');
      // screens pushed over the tabs don't redirect to login by themselves
      try {
        if (router.canDismiss()) router.dismissAll();
      } catch {
        /* navigation isn't mounted yet (still starting up) */
      }
    });
    (async () => {
      const s = await initSession();
      if (cancelled) return;
      if (s && !hasServerSession()) {
        // signed in with the old in-app check — that token can't access data any more
        await doLogout();
        setNotice('Sign-in was upgraded — please sign in again.');
      } else if (s) {
        // The token carries the role it was issued with; a changed role needs a fresh one.
        // supabase-js reports a failed request in `error` instead of throwing, so only a
        // reply without one says anything about the account. Offline, slow or failing:
        // keep the session; the check runs again next launch.
        const check = await Promise.race([
          getClient().from('members').select('role').eq('id', s.user.memberId ?? '').maybeSingle(),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), ROLE_CHECK_MS)),
        ]);
        if (cancelled) return;
        if (!getSession()) {
          setReady(true); // ended by the server while checking — onSessionEnded set the notice
          return;
        }
        if (check && !check.error) {
          const role = check.data?.role;
          if (!role || role !== getTokenClaims()?.app_role || role !== s.user.role) {
            await doLogout();
            setNotice(
              role ? 'Your role was changed — please sign in again.' : 'Your session has ended — please sign in again.',
            );
            setReady(true);
            return;
          }
        }
        setUser(s.user);
        setMess(s.mess);
      }
      setReady(true);
    })();
    return () => {
      cancelled = true;
      off();
    };
  }, []);

  const signIn = useCallback(async (username: string, password: string) => {
    const { user: u, mess: m } = await doLogin(username, password);
    setNotice(null);
    setUser(u);
    setMess(m);
    setViewMode('auto');
  }, []);

  const signOut = useCallback(async () => {
    await doLogout();
    setUser(null);
    setMess(null);
    setViewMode('auto');
  }, []);

  const isManager = !!user && MANAGER_ROLES.includes(user.role);
  const area: 'manager' | 'member' = isManager && viewMode === 'auto' ? 'manager' : 'member';

  const value = useMemo(
    () => ({ ready, user, mess, isManager, viewMode, setViewMode, area, signIn, signOut, notice }),
    [ready, user, mess, isManager, viewMode, area, signIn, signOut, notice],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
