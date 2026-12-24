/**
 * Calls to the mm-auth Edge Function, and the access token every DB query sends.
 *
 * mm-auth's access token lives 15 minutes. It is renewed with a refresh secret that is
 * single-use: each renewal returns a new one, and presenting a used one again makes the
 * server end the sign-in. So renewals are serialised and saved before they are used.
 * Port of getAccessToken / _refreshSession in the web app (js/core/config.js).
 */
import { SUPABASE_URL, SUPABASE_KEY } from './config';
import {
  clearSession,
  getSession,
  getSessionToken,
  readStoredSession,
  replaceTokens,
  tokenLive,
  type Mess,
  type SessionUser,
} from './session';

export class LoginError extends Error {
  /** HTTP status, or 0 when the server couldn't be reached. */
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

type AuthReply = {
  token?: string;
  refresh?: string;
  user?: SessionUser;
  mess?: Mess | null;
  ok?: boolean;
  error?: string;
};

export async function mmAuth(
  action: string,
  payload: Record<string, unknown>,
  token?: string | null,
): Promise<AuthReply> {
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/mm-auth`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_KEY,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ action, ...payload }),
    });
  } catch {
    throw new LoginError('Connection error. Check your network.');
  }
  const data = (await res.json().catch(() => ({}))) as AuthReply;
  if (!res.ok || data.error) {
    throw new LoginError(
      data.error || (res.status === 404 ? 'Sign-in service is not set up yet.' : 'Sign-in is unavailable right now.'),
      res.status,
    );
  }
  return data;
}

const SKEW_S = 60; // renew a minute early: clocks drift, requests take time
let refreshing: Promise<string | null> | null = null;
let onEnded: (() => void) | null = null;

/** Called when the server refuses to renew the sign-in (the session is already cleared). */
export function onSessionEnded(fn: () => void): () => void {
  onEnded = fn;
  return () => {
    if (onEnded === fn) onEnded = null;
  };
}

/** A current access token, renewed first if it is about to expire. */
export async function getAccessToken(): Promise<string | null> {
  const t = getSessionToken();
  if (!t || tokenLive(t, SKEW_S)) return t;
  if (!refreshing) {
    refreshing = renew().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function renew(): Promise<string | null> {
  // the background task may have renewed it from another JS context
  const stored = await readStoredSession();
  const s = getSession();
  if (!s) return null;
  if (stored?.refresh && stored.refresh !== s.refresh && stored.user.memberId === s.user.memberId) {
    await replaceTokens(stored.jwt, stored.refresh);
    if (tokenLive(stored.jwt, SKEW_S)) return stored.jwt;
  }
  const secret = getSession()?.refresh;
  if (!secret) return getSessionToken();
  try {
    const r = await mmAuth('refresh', { refresh: secret });
    // signed out (or in as someone else) while this was in flight
    if (getSession()?.refresh !== secret) return getSessionToken();
    if (r.token && r.refresh) await replaceTokens(r.token, r.refresh, r.user);
  } catch (e) {
    if (e instanceof LoginError && e.status === 401 && getSession()?.refresh === secret) {
      await clearSession();
      onEnded?.();
      return null;
    }
    // offline, a server error, or another context mid-renewal (409): keep the sign-in,
    // the next request tries again
  }
  return getSessionToken();
}
