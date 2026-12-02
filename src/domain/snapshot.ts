import { appliesOn, requiredUids, type HabitKind, type PairState } from './models';
import { computeStreak, progressOf } from './streak';

/** One habit as the home-screen widget needs it: who owes it, and how far each of you got. */
export type SnapHabit = {
  id: string;
  title: string;
  kind: HabitKind;
  target: number;
  unit: string;
  /** Steps done today. */
  mine: number;
  theirs: number;
  /** Whether this habit is yours / theirs to close at all (a personal habit is one-sided). */
  mineRequired: boolean;
  theirsRequired: boolean;
};

/** Small, serialisable summary of "how are we doing today": what the home-screen widget shows. */
export type Snapshot = {
  date: string;
  streak: number;
  myName: string;
  partnerName: string;
  myColor: string;
  partnerColor: string;
  /** Habits that apply today. */
  total: number;
  myTotal: number;
  partnerTotal: number;
  myDone: number;
  partnerDone: number;
  atRest: boolean;
  habits: SnapHabit[];
  /** epoch ms */
  at: number;
};

const TERRACOTTA = '#D98A7C';
const SAGE = '#8FA89B';
const colorOf = (i: 0 | 1) => (i === 0 ? TERRACOTTA : SAGE);

export function buildSnapshot(pair: PairState, today: string): Snapshot {
  const { me, partner, habits, completions } = pair;
  const info = computeStreak(today, habits, [me.uid, partner.uid], completions);
  const uids: [string, string] = [me.uid, partner.uid];

  const due = habits.filter((h) => appliesOn(h, today));
  const rows: SnapHabit[] = due.map((h) => {
    const who = requiredUids(h, uids);
    return {
      id: h.id,
      title: h.title,
      kind: h.kind,
      target: h.target,
      unit: h.unit,
      mine: Math.min(h.target, progressOf(completions, h.id, me.uid, today)),
      theirs: Math.min(h.target, progressOf(completions, h.id, partner.uid, today)),
      mineRequired: who.includes(me.uid),
      theirsRequired: who.includes(partner.uid),
    };
  });

  const myTotal = rows.filter((r) => r.mineRequired).length;
  const partnerTotal = rows.filter((r) => r.theirsRequired).length;

  return {
    date: today,
    streak: info.streak,
    myName: me.name,
    partnerName: partner.name,
    myColor: colorOf(me.colorIndex),
    partnerColor: colorOf(partner.colorIndex),
    total: rows.length,
    myTotal,
    partnerTotal,
    myDone: rows.filter((r) => r.mineRequired && r.mine >= r.target).length,
    partnerDone: rows.filter((r) => r.theirsRequired && r.theirs >= r.target).length,
    atRest: info.atRest,
    habits: rows,
    at: Date.now(),
  };
}

export function snapshotStatus(s: Snapshot): string {
  if (s.total === 0) return 'Nothing due today';
  const myLeft = s.myTotal - s.myDone;
  const theirLeft = s.partnerTotal - s.partnerDone;
  if (myLeft === 0 && theirLeft === 0) return 'Day secured';
  if (myLeft === 0) return `Waiting for ${s.partnerName}`;
  if (theirLeft === 0) return `${s.partnerName} is done · your turn`;
  return `${myLeft} left for you · ${theirLeft} for ${s.partnerName}`;
}
