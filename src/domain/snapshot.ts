import { appliesOn, memberUids, requiredUids, type HabitKind, type PairState } from './models';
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
  /** Null while you are still waiting for your partner. */
  partnerName: string | null;
  myColor: string;
  partnerColor: string;
  /** The invite code to pass on, while a seat is still free. */
  code: string;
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
  const uids = memberUids(pair);
  const info = computeStreak(today, habits, uids, completions);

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
      theirs: partner ? Math.min(h.target, progressOf(completions, h.id, partner.uid, today)) : 0,
      mineRequired: who.includes(me.uid),
      theirsRequired: !!partner && who.includes(partner.uid),
    };
  });

  const myTotal = rows.filter((r) => r.mineRequired).length;
  const partnerTotal = rows.filter((r) => r.theirsRequired).length;

  return {
    date: today,
    streak: info.streak,
    myName: me.name,
    partnerName: partner ? partner.name : null,
    myColor: colorOf(me.colorIndex),
    partnerColor: colorOf(partner ? partner.colorIndex : 1),
    code: pair.code,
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
  if (!s.partnerName) return s.code ? `Waiting for your partner · code ${s.code}` : 'Waiting for your partner';
  if (s.total === 0) return 'Nothing due today';
  const myLeft = s.myTotal - s.myDone;
  const theirLeft = s.partnerTotal - s.partnerDone;
  if (myLeft === 0 && theirLeft === 0) return 'Day secured';
  if (myLeft === 0) return `Waiting for ${s.partnerName}`;
  if (theirLeft === 0) return `${s.partnerName} is done · your turn`;
  return `${myLeft} left for you · ${theirLeft} for ${s.partnerName}`;
}
