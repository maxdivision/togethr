import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { PushReport } from '../domain/models';

export const CHANNEL_PARTNER = 'partner';
export const CHANNEL_REMINDER = 'reminders';

/**
 * A partner push arriving while the app is open is already shown as an in-app banner, so the system
 * banner stays silent. A reminder is always shown: it is the whole point of the reminder.
 */
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const reminder = (n.request.content.data as { kind?: string } | null)?.kind === 'reminder';
    return {
      shouldShowBanner: reminder,
      shouldShowList: true,
      shouldPlaySound: reminder,
      shouldSetBadge: false,
    };
  },
});

export type PushState = {
  /** Push is possible on this platform at all (not web). */
  supported: boolean;
  permission: 'granted' | 'denied' | 'undetermined' | 'unavailable';
  /** Set only when a token could be obtained. */
  token: string | null;
  /** Why there is no token, in words a person can act on. */
  error: string | null;
};

/** Android needs its channels to exist before anything is shown; safe to call repeatedly. */
export async function ensureChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_PARTNER, {
      name: 'Partner activity',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 120, 80, 120],
      lightColor: '#E5C185',
    });
    await Notifications.setNotificationChannelAsync(CHANNEL_REMINDER, {
      name: 'Habit reminders',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 90],
      lightColor: '#E5C185',
    });
    // The old single channel from the first build, kept so upgrades do not lose their sound setting.
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Togethr',
      importance: Notifications.AndroidImportance.HIGH,
    });
  } catch {
    /* channels are a nicety; never break the app for them */
  }
}

/** Asks for permission (once per install) and reports exactly what happened. */
export async function ensurePush(ask = true): Promise<PushState> {
  if (Platform.OS === 'web') {
    return { supported: false, permission: 'unavailable', token: null, error: 'Push is not available on web.' };
  }
  await ensureChannels();

  let status: string;
  try {
    status = (await Notifications.getPermissionsAsync()).status;
    if (status !== 'granted' && ask) status = (await Notifications.requestPermissionsAsync()).status;
  } catch (e) {
    return { supported: true, permission: 'unavailable', token: null, error: describe(e) };
  }
  if (status !== 'granted') {
    return {
      supported: true,
      permission: status === 'denied' ? 'denied' : 'undetermined',
      token: null,
      error: 'Notifications are turned off for Togethr in Android settings.',
    };
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig?.projectId;
  try {
    const token = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    return { supported: true, permission: 'granted', token: token.data, error: null };
  } catch (e) {
    // Almost always a missing FCM V1 service-account key on the Expo project.
    return { supported: true, permission: 'granted', token: null, error: describe(e) };
  }
}

export type ExactAlarmState = {
  /** Android may schedule this app's alarms at the exact minute. */
  granted: boolean;
  /** The system settings screen can still be opened to ask for it. */
  canAskAgain: boolean;
  /** Not an Android question at all (web). */
  relevant: boolean;
};

/**
 * Android 14 and later deny SCHEDULE_EXACT_ALARM to newly installed apps by default, and without it
 * every scheduled notification is delivered "at an approximate time" — which on a phone in doze can
 * mean hours, or not until the person next unlocks it. This is the single most common reason a
 * reminder "never arrived", so the app reports it rather than leaving people guessing.
 */
export async function exactAlarmState(): Promise<ExactAlarmState> {
  if (Platform.OS !== 'android') return { granted: true, canAskAgain: false, relevant: false };
  const get = (Notifications as Partial<typeof Notifications>).getExactAlarmPermissionsAsync;
  if (!get) return { granted: false, canAskAgain: false, relevant: false };
  try {
    const res = await get();
    return { granted: res.granted, canAskAgain: res.canAskAgain, relevant: true };
  } catch {
    return { granted: false, canAskAgain: false, relevant: true };
  }
}

/**
 * Opens the system screen where exact alarms can be allowed. Android restarts the app if the person
 * revokes the permission there, in which case this promise never settles, so it is raced with a
 * timeout and the state is read again afterwards.
 */
export async function requestExactAlarms(): Promise<ExactAlarmState> {
  if (Platform.OS !== 'android') return { granted: true, canAskAgain: false, relevant: false };
  const ask = (Notifications as Partial<typeof Notifications>).requestExactAlarmPermissionsAsync;
  if (!ask) return exactAlarmState();
  try {
    await Promise.race([ask(), new Promise((r) => setTimeout(r, 60_000))]);
  } catch {
    /* not declared, or the screen could not be opened */
  }
  return exactAlarmState();
}

/** Scheduled notifications this phone is holding, for the diagnostics screen. */
export async function scheduledCount(): Promise<number> {
  try {
    return (await Notifications.getAllScheduledNotificationsAsync()).length;
  } catch {
    return 0;
  }
}

type ExpoTicket = {
  data?: { status?: string; message?: string; details?: { error?: string } };
  errors?: { code?: string; message?: string }[];
};

/**
 * Sends one push through Expo's service and says in plain words what came back. Never throws:
 * a failed push must not break the action that triggered it.
 */
export async function sendExpoPush(message: {
  to: string;
  title: string;
  body: string;
  channelId?: string;
  data?: Record<string, unknown>;
}): Promise<PushReport> {
  const at = Date.now();
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        to: message.to,
        title: message.title,
        body: message.body,
        sound: 'default',
        priority: 'high',
        channelId: message.channelId ?? CHANNEL_PARTNER,
        data: message.data ?? {},
      }),
    });
    const json = (await res.json().catch(() => ({}))) as ExpoTicket;
    if (!res.ok) return { at, ok: false, detail: `Expo replied HTTP ${res.status}. ${firstError(json)}`.trim() };
    if (json.errors?.length) return { at, ok: false, detail: firstError(json) };
    const d = json.data;
    if (d?.status === 'ok') return { at, ok: true, detail: 'Accepted by Expo for delivery.' };
    if (d?.status === 'error') {
      const code = d.details?.error ?? 'unknown';
      return { at, ok: false, detail: `${code}: ${d.message ?? 'no message'}${hint(code)}` };
    }
    return { at, ok: false, detail: 'Expo returned an answer in a shape this app does not know.' };
  } catch (e) {
    return { at, ok: false, detail: `Could not reach Expo: ${describe(e)}` };
  }
}

function firstError(j: ExpoTicket): string {
  const e = j.errors?.[0];
  if (!e) return '';
  return `${e.code ?? 'error'}: ${e.message ?? ''}`.trim();
}

/** The two failures that actually happen, each with the one fix that cures it. */
function hint(code: string): string {
  if (code === 'DeviceNotRegistered') return ' — the partner reinstalled or turned notifications off; their phone needs to open the app once.';
  if (code === 'MismatchSenderId' || code === 'InvalidCredentials') {
    return ' — the Expo project has no FCM V1 key yet. Upload the Firebase service-account key (see README, "Push").';
  }
  return '';
}

export function describe(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}
