/**
 * Auth — sign-in and password changes go through the mm-auth Edge Function
 * (Mess-Manager-webapp/supabase/functions/mm-auth). Passwords are checked on the
 * server; the app never reads members.password. mm-auth returns a signed session
 * token (mess_id, member_id, app_role) that the database policies enforce.
 */
import { getSession, getSessionToken, replaceTokens, saveSession, clearSession, type Mess, type SessionUser } from './session';
import { resetClientCache } from './supabase';
import { LoginError, getAccessToken, mmAuth } from './mmAuth';

export { LoginError };

export async function login(
  username: string,
  password: string,
): Promise<{ user: SessionUser; mess: Mess | null }> {
  const user = username.trim();
  if (!user || !password) throw new LoginError('Enter username and password.');
  const r = await mmAuth('login', { username: user, password });
  if (!r.token || !r.user) throw new LoginError('Sign-in is unavailable right now.');
  await saveSession(r.user, r.mess ?? null, r.token, r.refresh ?? null);
  resetClientCache();
  return { user: r.user, mess: r.mess ?? null };
}

/** Drop what a sign-in leaves on this device besides the session: push token and cached data. */
export async function forgetDevice(): Promise<void> {
  resetClientCache();
  const { clearPushToken } = await import('./push');
  await clearPushToken().catch(() => {});
  const { clearCache } = await import('./offline');
  await clearCache();
}

export async function logout(): Promise<void> {
  // Drop the push token while the session token is still valid for RLS.
  try {
    const { clearPushToken } = await import('./push');
    await clearPushToken();
  } catch {
    /* non-fatal */
  }
  // End the sign-in on the server too, so a copy of its tokens stops working.
  const refresh = getSession()?.refresh;
  if (refresh) mmAuth('logout', { refresh }, getSessionToken()).catch(() => {});
  await clearSession();
  resetClientCache();
  const { clearCache } = await import('./offline');
  await clearCache();
}

/** Change your own password — mm-auth checks the current one on the server. */
export async function changePassword(
  _memberId: string,
  currentPw: string,
  newPw: string,
): Promise<void> {
  if (!currentPw) throw new LoginError('Enter your current password.');
  if (!newPw || newPw.length < 8) throw new LoginError('New password must be at least 8 characters.');
  if (newPw === currentPw) throw new LoginError('New password must be different from current.');
  const r = await mmAuth('change_password', { current: currentPw, next: newPw }, await getAccessToken());
  // The server ends every existing session on a password change and sends this device new tokens.
  if (r.token) await replaceTokens(r.token, r.refresh ?? null);
}
