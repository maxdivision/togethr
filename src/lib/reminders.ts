import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';
import { Platform } from 'react-native';
import { appliesOn, requiredUids, type Habit } from '../domain/models';
import { isoDate } from '../domain/streak';
import { CHANNEL_REMINDER, ensureChannels, ensurePush } from './push';

/**
 * Local reminders. These are handed to Android's own scheduler, so they arrive when the app is
 * closed or killed, with no server and no FCM involved. Each phone schedules its own from the
 * shared plan, and expo-notifications restores them after a reboot.
 */

const EVENING_KEY = 'togethr.eveningCheck.v1';
const EXACT_KEY = 'togethr.exactTiming.v1';
/** Android stops being generous past a few dozen alarms; a plan never needs more. */
const MAX_SCHEDULED = 60;

type OurData = { kind: 'reminder'; habitId?: string; slot?: string };

const isOurs = (n: Notifications.NotificationRequest) =>
  (n.content.data as OurData | null)?.kind === 'reminder';

function parse(time: string): { hour: number; minute: number } | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return m ? { hour: Number(m[1]), minute: Number(m[2]) } : null;
}

/** What one reminder says. The app is closed when it fires, so it cannot mention progress. */
function body(h: Habit): string {
  if (h.kind === 'count') {
    const step = h.unit ? `one ${h.unit}` : 'one step';
    return `${h.target} × ${h.unit || 'a day'} today. Do ${step} and hold your ring.`;
  }
  return 'Hold your ring when it is done.';
}

/**
 * Replaces every reminder this phone holds with the ones the current plan asks for.
 * Call it whenever the habits change, and when the app comes back to the foreground.
 */
export async function syncReminders(habits: Habit[], myUid: string, partnerUid: string): Promise<number> {
  if (Platform.OS === 'web') return 0;
  await ensureChannels();
  // 'bestEffort' is Android's default and it lets the system defer a reminder for battery saving,
  // which is exactly how "notifications do not arrive" starts. 'alarmClock' is never deferred but
  // needs the exact-alarm permission, so it stays the person's choice.
  const delivery: Notifications.NotificationDelivery = (await getExactTiming()) ? 'alarmClock' : 'bestEffort';

  try {
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      existing.filter(isOurs).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {})),
    );
  } catch {
    /* nothing scheduled yet */
  }

  const uids: [string, string] = [myUid, partnerUid];
  const mine = habits.filter((h) => requiredUids(h, uids).includes(myUid));

  let made = 0;
  for (const h of mine) {
    for (const time of h.reminders) {
      const at = parse(time);
      if (!at) continue;
      const everyDay = h.days.length === 7;
      const days = everyDay ? [null] : h.days;
      for (const day of days) {
        if (made >= MAX_SCHEDULED) break;
        const trigger: Notifications.NotificationTriggerInput =
          day === null
            ? {
                type: SchedulableTriggerInputTypes.DAILY,
                hour: at.hour,
                minute: at.minute,
                channelId: CHANNEL_REMINDER,
                delivery,
              }
            : {
                type: SchedulableTriggerInputTypes.WEEKLY,
                weekday: day + 1, // expo: 1 = Sunday
                hour: at.hour,
                minute: at.minute,
                channelId: CHANNEL_REMINDER,
                delivery,
              };
        try {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: h.title || 'Togethr',
              body: body(h),
              data: { kind: 'reminder', habitId: h.id } satisfies OurData,
            },
            trigger,
          });
          made++;
        } catch {
          /* one bad slot must not stop the rest */
        }
      }
    }
  }

  const evening = await getEveningCheck();
  if (evening && made < MAX_SCHEDULED) {
    const at = parse(evening);
    if (at) {
      try {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Still open today',
            body: 'Anything left before midnight keeps the streak waiting.',
            data: { kind: 'reminder', slot: 'evening' } satisfies OurData,
          },
          trigger: {
            type: SchedulableTriggerInputTypes.DAILY,
            hour: at.hour,
            minute: at.minute,
            channelId: CHANNEL_REMINDER,
            delivery,
          },
        });
        made++;
      } catch {
        /* ignore */
      }
    }
  }
  return made;
}

/** Removes every reminder this phone holds (used when a pair is left). */
export async function clearReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      existing.filter(isOurs).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {})),
    );
  } catch {
    /* ignore */
  }
}

/** The optional "anything left tonight?" nudge, "HH:MM" or null. Per phone, not shared. */
export async function getEveningCheck(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(EVENING_KEY);
    return raw && parse(raw) ? raw : null;
  } catch {
    return null;
  }
}

/**
 * Exact timing: schedules reminders as alarm-clock alarms, which Android never defers. Costs an
 * alarm icon in the status bar until each one fires. On by default, because the alternative is a
 * reminder that may arrive hours late or not until the phone is next unlocked.
 */
export async function getExactTiming(): Promise<boolean> {
  try {
    // On by default: a reminder that arrives whenever the system feels like it is not a reminder.
    // Without the exact-alarm permission Android downgrades it to 'bestEffort' on its own, so this
    // can never make scheduling fail.
    return (await AsyncStorage.getItem(EXACT_KEY)) !== '0';
  } catch {
    return true;
  }
}

export async function setExactTiming(on: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(EXACT_KEY, on ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export async function setEveningCheck(time: string | null): Promise<void> {
  try {
    if (time) await AsyncStorage.setItem(EVENING_KEY, time);
    else await AsyncStorage.removeItem(EVENING_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Fires a notification in a few seconds, so a person can see for themselves that they work.
 * Asks for permission first: without it Android drops the notification and says nothing.
 */
export async function sendTestReminder(): Promise<{ ok: boolean; problem: string | null }> {
  const state = await ensurePush();
  if (state.supported && state.permission !== 'granted') {
    return { ok: false, problem: state.error ?? 'Notifications are not allowed on this phone yet.' };
  }
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Togethr reminders work',
      body: 'This one was scheduled by your phone. Close the app, it still arrives.',
      data: { kind: 'reminder', slot: 'test' } satisfies OurData,
    },
    trigger: { type: SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 8, channelId: CHANNEL_REMINDER },
  });
  return { ok: true, problem: null };
}

/** Habits that still apply today, for the dashboard's "left today" line. */
export function dueToday(habits: Habit[]): Habit[] {
  const today = isoDate();
  return habits.filter((h) => appliesOn(h, today));
}
