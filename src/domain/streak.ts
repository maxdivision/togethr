import { appliesOn, requiredUids, type Completion, type Habit } from './models';

const pad = (n: number) => String(n).padStart(2, '0');

/** Device-local calendar date as yyyy-MM-dd. */
export function isoDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDate(new Date(y, m - 1, d + n));
}

export type StreakInfo = {
  /** Consecutive days on which everything that applied was closed by whoever had to close it. */
  streak: number;
  todayComplete: boolean;
  /** The streak was broken: neither today nor yesterday is complete (and there was a day to miss). */
  atRest: boolean;
};

const MAX_DAYS = 400;

/** How many steps `uid` has done of `habitId` on `date`. */
export function progressOf(completions: Completion[], habitId: string, uid: string, date: string): number {
  let n = 0;
  for (const c of completions) {
    if (c.habitId === habitId && c.uid === uid && c.date === date) n = Math.max(n, c.count);
  }
  return n;
}

/** Is this person finished with this habit for the day? */
export function isDone(completions: Completion[], habit: Habit, uid: string, date: string): boolean {
  return progressOf(completions, habit.id, uid, date) >= habit.target;
}

/**
 * Today counts if it is already complete, otherwise the streak is measured up to yesterday, so the
 * flame does not die mid-day. A habit only counts from its `createdOn` day on and only on the
 * weekdays it is set for, so adding a habit or a rest day never breaks history.
 */
export function computeStreak(
  today: string,
  habits: Habit[],
  uids: [string, string],
  completions: Completion[],
): StreakInfo {
  const byDay = new Map<string, Completion[]>();
  for (const c of completions) {
    const list = byDay.get(c.date);
    if (list) list.push(c);
    else byDay.set(c.date, [c]);
  }

  const complete = (day: string) => {
    const due = habits.filter((h) => appliesOn(h, day));
    if (due.length === 0) return false;
    const today = byDay.get(day) ?? [];
    return due.every((h) => {
      const who = requiredUids(h, uids);
      return who.length > 0 && who.every((u) => isDone(today, h, u, day));
    });
  };

  const todayComplete = complete(today);
  const yesterday = addDays(today, -1);
  let day = todayComplete ? today : yesterday;
  let streak = 0;
  while (streak < MAX_DAYS && complete(day)) {
    streak++;
    day = addDays(day, -1);
  }

  const hadADayToMiss = habits.some((h) => h.createdOn < yesterday);
  const atRest = !todayComplete && !complete(yesterday) && hadADayToMiss;
  return { streak, todayComplete, atRest };
}
