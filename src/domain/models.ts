export const MAX_HABITS = 6; // room for a real plan, still calm on screen
export const SYNC_WINDOW_MIN = 15;
export const MIN = 60_000;

export type Member = { uid: string; name: string; colorIndex: 0 | 1 };

/** 'check' = one hold and it is done. 'count' = done `target` times a day (water, sets, pages). */
export type HabitKind = 'check' | 'count';

/** 'shared' = both of you must close it for the streak. 'mine' = only its owner. */
export type HabitScope = 'shared' | 'mine';

export type Habit = {
  id: string;
  title: string;
  /** Free second line. Left empty it is derived from the plan ("5 × 1 glass of water"). */
  detail: string;
  /** ISO date: the habit only counts for the streak from this day on. */
  createdOn: string;
  order: number;

  // ---- the plan ----
  kind: HabitKind;
  /** How many times a day. 1 for a 'check'. */
  target: number;
  /** What one step is, e.g. "glass of water", "km", "page". Empty for a plain check. */
  unit: string;
  /** Weekdays it applies to, 0 = Sunday … 6 = Saturday. All seven by default. */
  days: number[];
  /** Local reminder times, "HH:MM". Each phone schedules these itself, so they work app-closed. */
  reminders: string[];
  scope: HabitScope;
  /** Owner uid for a 'mine' habit; '' for a shared one. */
  ownerUid: string;
};

/** A habit as it is created or edited. Everything but the title is optional. */
export type HabitDraft = {
  title: string;
  detail?: string;
  kind?: HabitKind;
  target?: number;
  unit?: string;
  days?: number[];
  reminders?: string[];
  scope?: HabitScope;
  ownerUid?: string;
};

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const MAX_TARGET = 20;
export const MAX_REMINDERS = 6;

/** Fills a partial habit record (old documents have no plan fields) with safe defaults. */
export function normalizeHabit(raw: Partial<Habit> & { id: string }): Habit {
  const kind: HabitKind = raw.kind === 'count' ? 'count' : 'check';
  const target = kind === 'count' ? clampInt(raw.target ?? 1, 1, MAX_TARGET) : 1;
  const days = Array.isArray(raw.days) && raw.days.length ? [...new Set(raw.days.filter(isWeekday))].sort() : ALL_DAYS;
  const reminders = (Array.isArray(raw.reminders) ? raw.reminders : []).filter(isTime).slice(0, MAX_REMINDERS).sort();
  const scope: HabitScope = raw.scope === 'mine' ? 'mine' : 'shared';
  return {
    id: raw.id,
    title: String(raw.title ?? '').trim(),
    detail: String(raw.detail ?? '').trim(),
    createdOn: String(raw.createdOn ?? '1970-01-01'),
    order: Number(raw.order ?? 0),
    kind,
    target,
    unit: String(raw.unit ?? '').trim(),
    days,
    reminders,
    scope,
    ownerUid: scope === 'mine' ? String(raw.ownerUid ?? '') : '',
  };
}

export function clampInt(n: number, lo: number, hi: number): number {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return lo;
  return Math.min(hi, Math.max(lo, v));
}

export const isWeekday = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 6;

export const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** "5 × glass of water · Mon–Fri · 08:00, 12:00" — the one line under a habit's name. */
export function planLine(h: Habit): string {
  const parts: string[] = [];
  if (h.kind === 'count') parts.push(h.unit ? `${h.target} × ${h.unit}` : `${h.target} × a day`);
  else if (h.unit) parts.push(h.unit);
  const d = daysLabel(h.days);
  if (d) parts.push(d);
  if (h.reminders.length) parts.push(h.reminders.join(', '));
  return parts.join(' · ');
}

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function daysLabel(days: number[]): string {
  const s = [...new Set(days)].sort();
  if (s.length === 7) return '';
  if (s.length === 5 && s.every((d) => d >= 1 && d <= 5)) return 'Mon–Fri';
  if (s.length === 2 && s.includes(0) && s.includes(6)) return 'Weekend';
  return s.map((d) => DAY_SHORT[d]).join(' ');
}

/** Does this habit apply on `date` (ISO yyyy-MM-dd)? */
export function appliesOn(h: Habit, date: string): boolean {
  if (date < h.createdOn) return false;
  const [y, m, d] = date.split('-').map(Number);
  return h.days.includes(new Date(y, m - 1, d).getDay());
}

/** Which of the two of you must close this habit for the day to count. */
export function requiredUids(h: Habit, uids: [string, string]): string[] {
  if (h.scope === 'shared') return [...uids];
  return uids.includes(h.ownerUid) ? [h.ownerUid] : [];
}

/** `uid` has done `habitId` on `date` (ISO, device-local) `count` times; `at` = last step, epoch ms. */
export type Completion = { habitId: string; uid: string; date: string; at: number; count: number };

export type Pulse = { id: string; fromUid: string; toUid: string; sentAt: number };

export type PairState = {
  pairId: string;
  me: Member;
  partner: Member;
  habits: Habit[];
  completions: Completion[];
  pulses: Pulse[];
};

export type Session =
  | { kind: 'loading' }
  | { kind: 'unpaired' }
  | { kind: 'waiting'; code: string; me: Member }
  | { kind: 'paired'; pair: PairState }
  | { kind: 'error'; message: string };

/** What went wrong the last time this phone tried to reach the partner's phone. */
export type PushReport = { at: number; ok: boolean; detail: string };

export interface Backend {
  subscribe(cb: (s: Session) => void): () => void;
  /** Creates a pair and returns the 6-digit invite code. */
  createPair(name: string): Promise<string>;
  /** Throws an Error with a human-readable message when the code is wrong or already used. */
  joinPair(code: string, name: string): Promise<void>;
  addHabit(draft: HabitDraft): Promise<void>;
  updateHabit(habitId: string, draft: HabitDraft): Promise<void>;
  removeHabit(habitId: string): Promise<void>;
  /** Sets how many steps of `habitId` you have done on `date`. 0 clears the day. */
  setProgress(habitId: string, date: string, count: number): Promise<void>;
  sendPulse(): Promise<void>;
  leavePair(): Promise<void>;
  /** Expo push token of this phone, so the partner's actions can reach it while the app is closed. */
  setPushToken(token: string): Promise<void>;
  /** My own uid, once signed in. */
  myUid(): Promise<string>;
  /** Result of the last push this phone sent, for the notification diagnostics screen. */
  lastPushReport(): PushReport | null;
}
