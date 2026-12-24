/**
 * Supabase clients — port of `sb` / `getClient()` from js/core/config.js.
 *
 *  - `anonClient`  : used during login / mess lookup, before a JWT exists.
 *  - `getClient()` : mess-scoped client that sends `Authorization: Bearer <jwt>`
 *                    so RLS can read `mess_id` from the token. It asks for a
 *                    current token before every request (tokens last 15 minutes).
 *                    Falls back to the anon client when no JWT is present.
 *
 * We do NOT use Supabase Auth — the web app has its own PBKDF2 credential
 * system — so session persistence / auto-refresh are disabled.
 */
import 'react-native-url-polyfill/auto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from './config';
import { getSessionToken } from './session';
import { getAccessToken } from './mmAuth';

const commonOptions = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
} as const;

export const anonClient: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY, commonOptions);

let _authedClient: SupabaseClient | null = null;

export function getClient(): SupabaseClient {
  if (!getSessionToken()) return anonClient;
  _authedClient ??= createClient(SUPABASE_URL, SUPABASE_KEY, {
    ...commonOptions,
    accessToken: getAccessToken,
  });
  return _authedClient;
}

/** Call after login/logout so the next getClient() starts from a fresh client. */
export function resetClientCache(): void {
  _authedClient = null;
}
