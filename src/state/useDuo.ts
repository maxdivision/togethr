import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as feel from '../lib/haptics';
import { promptForDay } from '../data/content';
import { syncReminders } from '../lib/reminders';
import {
  appliesOn,
  memberUids,
  requiredUids,
  MIN,
  SYNC_WINDOW_MIN,
  type Backend,
  type Completion,
  type Habit,
  type HabitDraft,
  type PairState,
} from '../domain/models';
import { buildSnapshot } from '../domain/snapshot';
import { computeStreak, isDone, isoDate, progressOf } from '../domain/streak';
import { pushToWidget } from '../widget/sync';
import type { Banner, Modal, ModalInput, PulseFx, Toast } from './types';

const SEEN_KEY = 'duo.seen.v1';
const PULSE_COOLDOWN_MS = 6000;

const ckey = (c: Completion) => `${c.date}|${c.habitId}|${c.uid}`;
/** A step forward is new when the count grew, not only when the row appeared. */
const cstate = (c: Completion) => `${ckey(c)}|${c.count}`;

/** Re-render when the device date changes (midnight) without any user action. */
function useToday(): string {
  const [today, setToday] = useState(isoDate());
  useEffect(() => {
    const id = setInterval(() => setToday(isoDate()), 30_000);
    return () => clearInterval(id);
  }, []);
  return today;
}

/**
 * Everything the dashboard needs, derived from REAL data (no seed, no simulation), plus the moments
 * that real changes trigger: partner banner, "in sync", sealed card, incoming pulse.
 */
export function useDuo(pair: PairState, backend: Backend) {
  const today = useToday();
  const { me, partner, habits, completions } = pair;
  /** One uid while you wait for your partner, two once they join. */
  const uids = useMemo(() => memberUids(pair), [pair]);

  const info = useMemo(() => computeStreak(today, habits, uids, completions), [today, habits, uids, completions]);

  /** Only what the plan asks for today: a habit set to Mon–Fri is simply absent on Sunday. */
  const due = useMemo(() => habits.filter((h) => appliesOn(h, today)), [habits, today]);

  const progress = useMemo(() => {
    const mine = new Map<string, number>();
    const theirs = new Map<string, number>();
    for (const h of due) {
      mine.set(h.id, progressOf(completions, h.id, me.uid, today));
      if (partner) theirs.set(h.id, progressOf(completions, h.id, partner.uid, today));
    }
    return { mine, theirs };
  }, [completions, due, today, me.uid, partner]);

  const mineDue = useMemo(() => due.filter((h) => requiredUids(h, uids).includes(me.uid)), [due, uids, me.uid]);
  const theirsDue = useMemo(
    () => (partner ? due.filter((h) => requiredUids(h, uids).includes(partner.uid)) : []),
    [due, uids, partner],
  );

  const myCount = mineDue.filter((h) => (progress.mine.get(h.id) ?? 0) >= h.target).length;
  const partnerCount = theirsDue.filter((h) => (progress.theirs.get(h.id) ?? 0) >= h.target).length;

  // Keep the home-screen widget in step with what this screen shows.
  useEffect(() => {
    pushToWidget(buildSnapshot(pair, today));
  }, [pair, today]);

  // Hand the plan's reminder times to the phone's own scheduler, so they arrive app-closed.
  useEffect(() => {
    void syncReminders(habits, me.uid, partner?.uid ?? '');
  }, [habits, me.uid, partner]);

  // ---- transient UI --------------------------------------------------------------------------------

  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [modals, setModals] = useState<Modal[]>([]);
  const [pulseFx, setPulseFx] = useState<PulseFx | null>(null);
  const [pulseCooling, setPulseCooling] = useState(false);
  /** Set when a push could not be delivered, so the screen can say so and offer the fix. */
  const [pushProblem, setPushProblem] = useState<string | null>(null);

  const seq = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  const flashToast = useCallback(
    (text: string) => {
      const id = ++seq.current;
      setToast({ id, text });
      later(() => setToast((t) => (t?.id === id ? null : t)), 2600);
    },
    [later],
  );

  const showBanner = useCallback(
    (text: string, action = 'Tap to send a pulse back') => {
      const id = ++seq.current;
      setBanner({ id, text, action });
      later(() => setBanner((b) => (b?.id === id ? null : b)), 5400);
    },
    [later],
  );

  const showModal = useCallback(
    (m: ModalInput, autoDismissMs?: number) => {
      const id = ++seq.current;
      setModals((q) => [...q, { ...m, id }]);
      if (autoDismissMs) later(() => setModals((q) => q.filter((x) => x.id !== id)), autoDismissMs);
    },
    [later],
  );

  const dismissModal = useCallback(() => setModals((q) => q.slice(1)), []);

  // ---- react to real changes ------------------------------------------------------------------------

  const seen = useRef<Set<string>>(new Set());
  const prev = useRef<PairState | null>(null);
  const mountedAt = useRef(Date.now());

  useEffect(() => {
    AsyncStorage.getItem(SEEN_KEY)
      .then((raw) => {
        if (raw) (JSON.parse(raw) as string[]).forEach((k) => seen.current.add(k));
      })
      .catch(() => {});
  }, []);

  const markSeen = useCallback((k: string) => {
    seen.current.add(k);
    AsyncStorage.setItem(SEEN_KEY, JSON.stringify([...seen.current].slice(-200))).catch(() => {});
  }, []);

  useEffect(() => {
    const before = prev.current;
    prev.current = pair;
    if (!partner) return; // nothing arrives from a partner who has not joined yet

    // Pulses from the partner: only ones that arrive while the app is open (or very recently).
    for (const p of pair.pulses) {
      const k = `pulse|${p.id}`;
      if (p.toUid !== me.uid || seen.current.has(k)) continue;
      markSeen(k);
      if (p.sentAt >= mountedAt.current - 60_000) {
        const id = ++seq.current;
        feel.heartbeat();
        setPulseFx({ id, tone: 'receive' });
        showBanner(`${partner.name} sent you a pulse`);
      }
    }

    if (!before) return; // first snapshot: nothing is "new"

    const beforeStates = new Set(before.completions.map(cstate));
    const changed = pair.completions.filter((c) => !beforeStates.has(cstate(c)) && c.date === today);

    for (const c of changed) {
      const habit = pair.habits.find((h) => h.id === c.habitId);
      if (!habit) continue;
      const finished = c.count >= habit.target;

      if (c.uid === partner.uid && finished) {
        feel.soft();
        showBanner(`${partner.name} completed “${habit.title}”`);
      }

      if (!finished) continue;
      const bothRequired = requiredUids(habit, uids).length === 2;
      if (!bothRequired) continue;

      const mine = pair.completions.find((x) => x.habitId === c.habitId && x.uid === me.uid && x.date === today);
      const theirs = pair.completions.find((x) => x.habitId === c.habitId && x.uid === partner.uid && x.date === today);
      if (
        mine &&
        theirs &&
        isDone([mine], habit, me.uid, today) &&
        isDone([theirs], habit, partner.uid, today)
      ) {
        const minutes = Math.max(1, Math.round(Math.abs(mine.at - theirs.at) / MIN));
        const k = `sync|${today}|${habit.id}`;
        if (minutes <= SYNC_WINDOW_MIN && !seen.current.has(k)) {
          markSeen(k);
          later(
            () => {
              feel.resonance();
              showModal({ kind: 'sync', minutes, habit: habit.title }, 6500);
            },
            c.uid === me.uid ? 700 : 450,
          );
        }
      }
    }

    // The whole day just closed: streak grew, and a sealed card arrives. The streak number picks
    // it, so both phones open the same card.
    const beforeInfo = computeStreak(today, before.habits, uids, before.completions);
    if (!beforeInfo.todayComplete && info.todayComplete) {
      later(
        () => flashToast(`Day done · ${info.streak} ${info.streak === 1 ? 'day' : 'days'} in a row`),
        1100,
      );
      const k = `env|${today}`;
      if (!seen.current.has(k)) {
        markSeen(k);
        later(
          () => showModal({ kind: 'envelope', day: info.streak, prompt: promptForDay(info.streak) }),
          1700,
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pair]);

  // ---- actions -------------------------------------------------------------------------------------

  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      try {
        await fn();
      } catch (e) {
        flashToast(e instanceof Error ? e.message : 'Something went wrong');
      }
    },
    [flashToast],
  );

  /** One step of a counted habit, or the whole thing for a plain check. */
  const step = useCallback(
    (habit: Habit) => {
      const now = Math.min(habit.target, (progress.mine.get(habit.id) ?? 0) + 1);
      if (now >= habit.target) flashToast(`${habit.title} · complete`);
      else flashToast(`${habit.title} · ${now} of ${habit.target}`);
      return run(() => backend.setProgress(habit.id, isoDate(), now));
    },
    [backend, flashToast, progress.mine, run],
  );

  /** Clears today for this habit. No dialog: a one-second hold is the confirmation. */
  const undo = useCallback(
    (habit: Habit) => {
      feel.soft();
      flashToast(`${habit.title} · reopened`);
      return run(() => backend.setProgress(habit.id, isoDate(), 0));
    },
    [backend, flashToast, run],
  );

  /**
   * A pulse is only worth anything if it reaches the other phone, so we report what the push
   * service actually said instead of animating and staying quiet.
   */
  const sendPulse = useCallback(async () => {
    if (pulseCooling || !partner) return;
    feel.heartbeat();
    setPulseFx({ id: ++seq.current, tone: 'send' });
    setPulseCooling(true);
    later(() => setPulseCooling(false), PULSE_COOLDOWN_MS);
    await run(() => backend.sendPulse());
    flashToast(`Nudge sent to ${partner.name}`);
    // Delivery happens on the server, so the only honest answer comes back a moment later.
    later(async () => {
      try {
        const { partner: report } = await backend.deliveryReports();
        if (report && !report.ok && Date.now() - report.at < 60_000) setPushProblem(report.detail);
      } catch {
        /* offline: the screen already says so */
      }
    }, 4000);
  }, [backend, flashToast, later, partner, pulseCooling, run]);

  const answerBanner = useCallback(() => {
    setBanner(null);
    return sendPulse();
  }, [sendPulse]);

  const addHabit = useCallback((draft: HabitDraft) => run(() => backend.addHabit(draft)), [backend, run]);
  const updateHabit = useCallback(
    (id: string, draft: HabitDraft) => run(() => backend.updateHabit(id, draft)),
    [backend, run],
  );
  const removeHabit = useCallback((id: string) => run(() => backend.removeHabit(id)), [backend, run]);
  const leave = useCallback(() => run(() => backend.leavePair()), [backend, run]);

  const closed = myCount + partnerCount;
  const totalSlots = mineDue.length + theirsDue.length;

  return {
    info,
    due,
    progress,
    mineDue,
    theirsDue,
    fraction: totalSlots ? closed / totalSlots : 0,
    myCount,
    partnerCount,
    myTotal: mineDue.length,
    partnerTotal: theirsDue.length,
    partnerOpen: partnerCount < theirsDue.length,
    ui: { banner, toast, modals, pulseFx, pulseCooling, pushProblem, clearPushProblem: () => setPushProblem(null) },
    actions: { step, undo, sendPulse, answerBanner, addHabit, updateHabit, removeHabit, leave, dismissModal },
  };
}
