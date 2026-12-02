import type { PairState } from './models';
import { computeStreak } from './streak';

/** Small, serialisable summary of "how are we doing today": what the home-screen widget shows. */
export type Snapshot = {
  date: string;
  streak: number;
  myName: string;
  partnerName: string;
  total: number;
  myDone: number;
  partnerDone: number;
  atRest: boolean;
  /** epoch ms */
  at: number;
};

export function buildSnapshot(pair: PairState, today: string): Snapshot {
  const { me, partner, habits, completions } = pair;
  const info = computeStreak(today, habits, [me.uid, partner.uid], completions);
  const mine = new Set<string>();
  const theirs = new Set<string>();
  for (const c of completions) {
    if (c.date !== today) continue;
    (c.uid === me.uid ? mine : theirs).add(c.habitId);
  }
  const count = (s: Set<string>) => habits.filter((h) => s.has(h.id)).length;
  return {
    date: today,
    streak: info.streak,
    myName: me.name,
    partnerName: partner.name,
    total: habits.length,
    myDone: count(mine),
    partnerDone: count(theirs),
    atRest: info.atRest,
    at: Date.now(),
  };
}

export function snapshotStatus(s: Snapshot): string {
  if (s.total === 0) return 'Add your first habit';
  const myLeft = s.total - s.myDone;
  const theirLeft = s.total - s.partnerDone;
  if (myLeft === 0 && theirLeft === 0) return 'Day secured';
  if (myLeft === 0) return `Waiting for ${s.partnerName}`;
  if (theirLeft === 0) return `${s.partnerName} is done. Your turn`;
  return `${myLeft} left for you`;
}
