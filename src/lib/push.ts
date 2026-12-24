/**
 * Notifications.
 *
 * Primary channel (real build + backend set up, see PUSH_SETUP.md): the device
 * registers an Expo push token into `push_tokens`; the send-push edge function
 * delivers instantly, app open or not.
 *
 * Fallback (Expo Go, or before the backend is wired, or push permission denied):
 * poll `broadcasts` / `notifications` on launch, on resume, every 60s in the
 * foreground, and ~every 15 min in the background (see backgroundPoll.ts), and
 * raise a LOCAL notification for anything unseen.
 *
 * A shared `*_SEEN` list in AsyncStorage dedupes across all of these paths.
 */
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import type * as NotificationsModule from 'expo-notifications';
import * as Device from 'expo-device';
import { getSession } from './session';
import {
  dbGetActiveBroadcasts,
  dbGetRecentNotifications,
  dbUpsertPushToken,
  dbDeletePushToken,
} from './db';

const SEEN_KEY = 'mm_push_seen_broadcasts';
const MEAL_SEEN_KEY = 'mm_push_seen_meal_updates';

let configured = false;

/**
 * Guards against two polls running at once (app-resume + the catch-up interval
 * tick can both fire within the same second). Without this, both reads see the
 * same "seen" list and each fires its own notification for the new row.
 */
/**
 * expo-notifications throws on import inside Android Expo Go (remote push was
 * removed from it in SDK 53), which would take the whole app down. There we
 * load a harmless stand-in instead; real builds and iOS Expo Go use the real
 * module. Use a development build / the APK to test notifications.
 */
const IN_EXPO_GO = Constants.executionEnvironment === 'storeClient';
export const PUSH_SUPPORTED = !(Platform.OS === 'android' && IN_EXPO_GO);

const notificationsStub = {
  AndroidImportance: { HIGH: 4 },
  setNotificationHandler: () => {},
  setNotificationChannelAsync: async () => null,
  addNotificationReceivedListener: () => ({ remove: () => {} }),
  getPermissionsAsync: async () => ({ status: 'denied' }),
  requestPermissionsAsync: async () => ({ status: 'denied' }),
  getExpoPushTokenAsync: async () => {
    throw new Error('Push notifications are not available in Expo Go on Android.');
  },
  scheduleNotificationAsync: async () => '',
} as unknown as typeof NotificationsModule;

let Notifications: typeof NotificationsModule = notificationsStub;
if (PUSH_SUPPORTED) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    Notifications = require('expo-notifications');
  } catch {
    Notifications = notificationsStub;
  }
}

let broadcastsBusy = false;
let mealUpdatesBusy = false;

export function configureNotifications() {
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync('broadcasts', {
      name: 'Broadcasts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 100, 200],
    }).catch(() => {});
  }
  // A remote push already carries the row id; record it so the fallback poller
  // doesn't raise a second, local notification for the same change.
  Notifications.addNotificationReceivedListener((n) => {
    const d = n.request?.content?.data as { rowId?: string; table?: string } | undefined;
    if (d?.rowId && d?.table) markPushRowSeen(d.table, d.rowId).catch(() => {});
  });
}

/** Append a row id to the relevant "already handled" list. */
export async function markPushRowSeen(table: string, rowId: string): Promise<void> {
  const key = table === 'broadcasts' ? SEEN_KEY : MEAL_SEEN_KEY;
  let seen: string[] = [];
  try {
    seen = JSON.parse((await AsyncStorage.getItem(key)) || '[]');
  } catch {
    seen = [];
  }
  if (!seen.includes(rowId)) {
    seen.push(rowId);
    await AsyncStorage.setItem(key, JSON.stringify(seen.slice(-80)));
  }
}

export async function ensurePermission(canPrompt = true): Promise<boolean> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status === 'granted') return true;
    if (!canPrompt) return false; // e.g. running from a headless background task
    const req = await Notifications.requestPermissionsAsync();
    return req.status === 'granted';
  } catch {
    return false;
  }
}

const LAST_TOKEN_KEY = 'mm_push_token';
const LAST_RESULT_KEY = 'mm_push_last_result';

async function recordResult(patch: { token?: string | null; error?: string | null }): Promise<void> {
  try {
    await AsyncStorage.setItem(
      LAST_RESULT_KEY,
      JSON.stringify({ token: null, error: null, ...patch, at: new Date().toISOString() }),
    );
  } catch {
    /* ignore */
  }
}

/**
 * Gets this device's Expo push token in a real build and stores it against the
 * signed-in member (server-side) so the send-push edge function can reach them.
 * No-op in Expo Go / simulator. Records why it failed (see getPushDiagnostics).
 */
export async function registerPushToken(force = false): Promise<string | null> {
  if (!getSession()?.user) return null;
  if (!PUSH_SUPPORTED) {
    await recordResult({ error: 'Push is not available in Expo Go on Android — use the installed app (APK).' });
    return null;
  }
  if (!Device.isDevice) {
    await recordResult({ error: 'Not a physical device (emulator / Expo Go get no push token).' });
    return null;
  }
  try {
    if (!(await ensurePermission())) {
      await recordResult({ error: 'Notification permission not granted.' });
      return null;
    }
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      (Constants as any).easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    if (!token) {
      await recordResult({ error: 'getExpoPushTokenAsync returned nothing.' });
      return null;
    }
    const last = await AsyncStorage.getItem(LAST_TOKEN_KEY);
    if (force || last !== token) {
      try {
        await dbUpsertPushToken(token, Platform.OS);
      } catch (e: any) {
        await AsyncStorage.removeItem(LAST_TOKEN_KEY); // so the next run retries the DB write
        await recordResult({ token, error: 'Token OK but server save failed: ' + (e?.message ?? e) });
        return token;
      }
      await AsyncStorage.setItem(LAST_TOKEN_KEY, token);
    }
    await recordResult({ token, error: null });
    return token;
  } catch (e: any) {
    await recordResult({ error: 'getExpoPushTokenAsync threw: ' + (e?.message ?? String(e)) });
    return null; // Expo Go can't get a token on SDK 53+
  }
}

export type PushDiagnostics = {
  isDevice: boolean;
  permission: string;
  projectId: string | null;
  token: string | null;
  lastError: string | null;
  lastRunAt: string | null;
};

export async function getPushDiagnostics(): Promise<PushDiagnostics> {
  let permission = 'unknown';
  try {
    permission = (await Notifications.getPermissionsAsync()).status;
  } catch {
    permission = 'error';
  }
  let last: { token?: string; error?: string; at?: string } = {};
  try {
    last = JSON.parse((await AsyncStorage.getItem(LAST_RESULT_KEY)) || '{}');
  } catch {
    /* ignore */
  }
  const storedToken = await AsyncStorage.getItem(LAST_TOKEN_KEY);
  return {
    isDevice: Device.isDevice,
    permission,
    projectId:
      Constants.expoConfig?.extra?.eas?.projectId ??
      (Constants as any).easConfig?.projectId ??
      null,
    token: last.token ?? storedToken ?? null,
    lastError: last.error ?? null,
    lastRunAt: last.at ?? null,
  };
}

/**
 * Sends a push straight to THIS device via Expo's API — bypasses the webhook and
 * edge function. Proves (or disproves) the Expo → FCM → device leg on its own.
 * Returns Expo's raw response for display.
 */
export async function sendSelfTestPush(): Promise<string> {
  const token = (await AsyncStorage.getItem(LAST_TOKEN_KEY)) || (await registerPushToken());
  if (!token) return 'No push token on this device — see the error above.';
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        to: token,
        title: 'Test notification',
        body: 'Expo → FCM → this device works. Close the app and check delivery too.',
        priority: 'high',
        channelId: 'broadcasts',
      }),
    });
    return JSON.stringify(await res.json());
  } catch (e: any) {
    return 'Request failed: ' + (e?.message ?? String(e));
  }
}

/** Fire a purely local notification — proves the OS notification path + channel. */
export async function fireLocalTestNotification(): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Local test',
      body: 'If you see this, notifications are allowed on this device.',
      ...(Platform.OS === 'android' ? { channelId: 'broadcasts' } : {}),
    },
    trigger: null,
  });
}

/** Remove this device's token on sign-out so a signed-out phone stops buzzing. */
export async function clearPushToken(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(LAST_TOKEN_KEY);
    if (token) await dbDeletePushToken(token);
  } catch {
    /* best effort */
  }
  // always forget it here, so whoever signs in next registers this device again
  await AsyncStorage.removeItem(LAST_TOKEN_KEY).catch(() => {});
}

/** Poll broadcasts and fire a local notification for any not seen before. */
export async function checkForNewBroadcasts(canPrompt = true): Promise<void> {
  if (!getSession()?.user || broadcastsBusy) return;
  broadcastsBusy = true;
  try {
    let seen: string[] = [];
    try {
      seen = JSON.parse((await AsyncStorage.getItem(SEEN_KEY)) || '[]');
    } catch {
      seen = [];
    }
    let bcs;
    try {
      bcs = await dbGetActiveBroadcasts();
    } catch {
      return;
    }
    const seenSet = new Set(seen);
    const fresh = bcs.filter((b) => !seenSet.has(b.id));
    // On the very first run just record the baseline — don't spam every broadcast.
    const firstRun = seen.length === 0;
    // Persist the new baseline before notifying so a later poll (or the
    // background task, a separate JS context) sees these ids as already handled.
    await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(bcs.map((b) => b.id)));
    if (firstRun || fresh.length === 0) return;

    if (!(await ensurePermission(canPrompt))) return;
    for (const b of fresh.slice(0, 5)) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: b.priority === 'urgent' ? 'Urgent broadcast' : 'New broadcast',
          body: b.message,
          ...(Platform.OS === 'android' ? { channelId: 'broadcasts' } : {}),
        },
        trigger: null,
      }).catch(() => {});
    }
  } finally {
    broadcastsBusy = false;
  }
}

/**
 * Poll meal-update notifications and raise a local notification for every member
 * whenever someone else changes a meal entry. Works in Expo Go.
 */
export async function checkForMealUpdates(canPrompt = true): Promise<void> {
  const me = getSession()?.user;
  if (!me || mealUpdatesBusy) return;
  mealUpdatesBusy = true;
  try {
    let seen: string[] = [];
    try {
      seen = JSON.parse((await AsyncStorage.getItem(MEAL_SEEN_KEY)) || '[]');
    } catch {
      seen = [];
    }

    let rows;
    try {
      rows = await dbGetRecentNotifications(25);
    } catch {
      return;
    }
    const mealRows = rows.filter((r) => r.type === 'meal_update' || r.type === 'meal_edit');

    const seenSet = new Set(seen);
    const firstRun = seen.length === 0;
    const fresh = mealRows.filter((r) => !seenSet.has(r.id) && r.from_id !== me.memberId);
    // Record the baseline before the first yield so a second poll can't re-notify.
    await AsyncStorage.setItem(
      MEAL_SEEN_KEY,
      JSON.stringify(mealRows.map((r) => r.id).slice(0, 60)),
    );
    if (firstRun || fresh.length === 0) return;
    if (!(await ensurePermission(canPrompt))) return;

    for (const r of fresh.slice(0, 4)) {
      const d = r.data || {};
      const detail =
        d.day != null || d.night != null
          ? `Day ${d.day ?? 0} · Night ${d.night ?? 0}`
          : 'Meal sheet updated';
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `${r.from_name} updated a meal`,
          body: `${r.date} — ${detail}`,
          ...(Platform.OS === 'android' ? { channelId: 'broadcasts' } : {}),
        },
        trigger: null,
      }).catch(() => {});
    }
  } finally {
    mealUpdatesBusy = false;
  }
}
