/**
 * Session storage — port of saveSession / loadSession / clearSession +
 * _getSessionToken from the web app, backed by AsyncStorage instead of
 * localStorage.
 *
 * The session holds the signed JWT from the mm-auth Edge Function; every DB
 * query sends it so the database can scope access to one mess and role.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SESSION_TTL_MS } from './config';

const STORAGE_KEY = 'mm_session';

export type SessionUser = {
  name: string;
  username: string;
  role: string;
  memberId: string | null;
};

export type Mess = {
  id: string;
  name: string;
  location?: string;
  created_at?: string;
};

export type Session = {
  user: SessionUser;
  mess: Mess | null;
  jwt: string | null;
  /** Single-use secret that renews `jwt` (see mmAuth.ts). */
  refresh?: string | null;
  exp: number;
};

let _session: Session | null = null;

/** Load the persisted session into memory. Call once on app boot. */
export async function initSession(): Promise<Session | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) {
      _session = null;
      return null;
    }
    const parsed = JSON.parse(raw) as Session;
    if (!parsed.exp || Date.now() > parsed.exp) {
      await clearSession();
      return null;
    }
    _session = parsed;
    return _session;
  } catch {
    _session = null;
    return null;
  }
}

export async function saveSession(
  user: SessionUser,
  mess: Mess | null,
  jwt: string | null = null,
  refresh: string | null = null,
): Promise<Session> {
  _session = { user, mess, jwt, refresh, exp: Date.now() + SESSION_TTL_MS };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(_session));
  return _session;
}

/** Swap in renewed tokens; the sign-in keeps its original end date. */
export async function replaceTokens(
  jwt: string | null,
  refresh: string | null,
  user?: SessionUser,
): Promise<void> {
  if (!_session) return;
  _session = { ..._session, jwt, refresh, user: user ?? _session.user };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(_session));
}

/** What is on disk right now, without touching the in-memory session. */
export async function readStoredSession(): Promise<Session | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  _session = null;
  await AsyncStorage.multiRemove([STORAGE_KEY, 'mm_user', 'mm_mess']);
}

/** Synchronous access to the in-memory session (after initSession). */
export function getSession(): Session | null {
  return _session;
}

export function getSessionToken(): string | null {
  return _session?.jwt ?? null;
}

function claimsOf(jwt: string | null | undefined): Record<string, any> | null {
  if (!jwt) return null;
  try {
    const part = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(globalThis.atob(part + '='.repeat((4 - (part.length % 4)) % 4)));
  } catch {
    return null;
  }
}

/** Claims inside the session token, or null if there is none / it can't be read. */
export function getTokenClaims(): Record<string, any> | null {
  return claimsOf(_session?.jwt);
}

/** True while the token has more than `skew` seconds left. */
export function tokenLive(jwt: string | null | undefined, skew = 0): boolean {
  const c = claimsOf(jwt);
  return !!c && (!c.exp || (c.exp - skew) * 1000 > Date.now());
}

/**
 * True when the session was issued by mm-auth (has app_role) and is still valid or renewable.
 * Sessions from the old in-app sign-in have no such token and must sign in again.
 */
export function hasServerSession(): boolean {
  const c = getTokenClaims();
  return typeof c?.app_role === 'string' && (!!_session?.refresh || tokenLive(_session?.jwt));
}

export function getMessId(): string {
  const id = _session?.mess?.id;
  if (!id) throw new Error('No mess loaded — please sign out and sign in again.');
  return id;
}
