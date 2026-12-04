import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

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

/**
 * The phone's own FCM token. Whatever sends the notifications — the Cloud Function or the worker —
 * addresses this token directly, so nothing has to authenticate against FCM from here.
 *
 * The two platforms reach the same kind of token by different roads. On Android the system token is
 * already an FCM one. An iPhone is issued an APNs token instead, which FCM cannot address, so
 * Firebase Messaging registers that token with FCM and hands back one that it can. Both end up in
 * the same list, and a pair made of one of each works without either side knowing the difference.
 */
export async function deviceToken(): Promise<string | null> {
  if (Platform.OS === 'android') {
    try {
      const token = await Notifications.getDevicePushTokenAsync();
      return typeof token.data === 'string' ? token.data : null;
    } catch {
      // Almost always a missing or mismatched google-services.json.
      return null;
    }
  }

  if (Platform.OS === 'ios') {
    try {
      type Messaging = {
        isDeviceRegisteredForRemoteMessages: boolean;
        registerDeviceForRemoteMessages(): Promise<unknown>;
        getToken(): Promise<string>;
      };
      const messaging = require('@react-native-firebase/messaging').default as () => Messaging;
      const m = messaging();
      // APNs has to have issued a token before FCM can exchange it for one of its own.
      if (!m.isDeviceRegisteredForRemoteMessages) {
        await m.registerDeviceForRemoteMessages();
      }
      const token = await m.getToken();
      return typeof token === 'string' && token.length > 0 ? token : null;
    } catch {
      // Expo Go, a missing GoogleService-Info.plist, or no APNs key on the Firebase project.
      return null;
    }
  }

  return null;
}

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
      error:
        Platform.OS === 'ios'
          ? 'Notifications are turned off for Togethr in iPhone settings.'
          : 'Notifications are turned off for Togethr in Android settings.',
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

export function describe(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'string') return e;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}
