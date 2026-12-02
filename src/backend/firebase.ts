import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { getAuth, initializeAuth, signInAnonymously, type Auth } from 'firebase/auth';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  updateDoc,
  getDoc,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { Platform } from 'react-native';
import { firebaseConfig } from './config';
import { addDays, isoDate } from '../domain/streak';
import {
  normalizeHabit,
  type Backend,
  type Completion,
  type Habit,
  type HabitDraft,
  type Member,
  type PairState,
  type Pulse,
  type PushReport,
  type Session,
} from '../domain/models';
import { CHANNEL_PARTNER, describe, sendExpoPush } from '../lib/push';

/** Firestore layout (see firestore.rules):
 *  users/{uid}                              { pairId, pushToken }
 *  codes/{code}                             { pairId, createdBy, createdAt }
 *  pairs/{pairId}                           { code, members[], names{}, colors{}, tokens{}, createdAt }
 *  pairs/{pairId}/habits/{id}               { title, detail, createdOn, order, kind, target, unit, days[], reminders[], scope, ownerUid }
 *  pairs/{pairId}/completions/{date_habit_uid}  { habitId, uid, date, at, count }
 *  pairs/{pairId}/pulses/{id}               { fromUid, toUid, sentAt }
 */

const HISTORY_DAYS = 400;

function makeAuth(): Auth {
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  if (Platform.OS === 'web') return getAuth(app);
  // The RN persistence helper is only in the react-native build of firebase/auth, so it is not in the
  // default type declarations.
  const getRNPersistence = (FirebaseAuth as any).getReactNativePersistence;
  try {
    return initializeAuth(app, { persistence: getRNPersistence(AsyncStorage) });
  } catch {
    return getAuth(app); // already initialised (fast refresh)
  }
}

/** Only the plan fields a draft actually sets, so an edit never wipes what it did not touch. */
function draftFields(draft: HabitDraft): DocumentData {
  const out: DocumentData = {};
  if (draft.title !== undefined) out.title = draft.title.trim().slice(0, 40);
  if (draft.detail !== undefined) out.detail = draft.detail.trim().slice(0, 60);
  if (draft.kind !== undefined) out.kind = draft.kind;
  if (draft.target !== undefined) out.target = draft.target;
  if (draft.unit !== undefined) out.unit = draft.unit.trim().slice(0, 24);
  if (draft.days !== undefined) out.days = draft.days;
  if (draft.reminders !== undefined) out.reminders = draft.reminders;
  if (draft.scope !== undefined) out.scope = draft.scope;
  if (draft.ownerUid !== undefined) out.ownerUid = draft.ownerUid;
  return out;
}

export class FirebaseBackend implements Backend {
  private auth: Auth;
  private db: Firestore;
  private report: PushReport | null = null;

  constructor() {
    this.auth = makeAuth();
    this.db = getFirestore(getApps().length ? getApp() : initializeApp(firebaseConfig));
  }

  private async uid(): Promise<string> {
    if (this.auth.currentUser) return this.auth.currentUser.uid;
    return (await signInAnonymously(this.auth)).user.uid;
  }

  myUid(): Promise<string> {
    return this.uid();
  }

  lastPushReport(): PushReport | null {
    return this.report;
  }

  private userRef = (uid: string) => doc(this.db, 'users', uid);
  private pairRef = (pairId: string) => doc(this.db, 'pairs', pairId);

  private async pairIdOf(uid: string): Promise<string> {
    const snap = await getDoc(this.userRef(uid));
    const id = snap.exists() ? (snap.data().pairId as string | undefined) : undefined;
    if (!id) throw new Error('You are not paired yet');
    return id;
  }

  // ---- state ----------------------------------------------------------------------------------

  subscribe(cb: (s: Session) => void): () => void {
    let cancelled = false;
    let userUnsub: (() => void) | null = null;
    let pairUnsubs: (() => void)[] = [];
    const clearPair = () => {
      pairUnsubs.forEach((f) => f());
      pairUnsubs = [];
    };
    const fail = (e: unknown) => cb({ kind: 'error', message: e instanceof Error ? e.message : String(e) });

    (async () => {
      try {
        const uid = await this.uid();
        if (cancelled) return;
        userUnsub = onSnapshot(
          this.userRef(uid),
          (snap) => {
            const pairId = snap.exists() ? (snap.data().pairId as string | undefined) : undefined;
            clearPair();
            if (!pairId) return cb({ kind: 'unpaired' });
            pairUnsubs = this.listenPair(uid, pairId, cb, fail);
          },
          fail,
        );
      } catch (e) {
        fail(e);
      }
    })();

    return () => {
      cancelled = true;
      clearPair();
      userUnsub?.();
    };
  }

  private listenPair(uid: string, pairId: string, cb: (s: Session) => void, fail: (e: unknown) => void) {
    const pair = this.pairRef(pairId);
    let pairDoc: DocumentData | null | undefined;
    let habits: QueryDocumentSnapshot[] | undefined;
    let completions: QueryDocumentSnapshot[] | undefined;
    let pulses: QueryDocumentSnapshot[] | undefined;

    const emit = () => {
      if (pairDoc === undefined || !habits || !completions || !pulses) return;
      cb(pairDoc === null ? { kind: 'loading' } : build(uid, pairId, pairDoc, habits, completions, pulses));
    };

    const cutoff = addDays(isoDate(), -HISTORY_DAYS);
    return [
      onSnapshot(pair, (s) => ((pairDoc = s.exists() ? s.data() : null), emit()), fail),
      onSnapshot(collection(pair, 'habits'), (s) => ((habits = s.docs), emit()), fail),
      onSnapshot(
        query(collection(pair, 'completions'), where('date', '>=', cutoff)),
        (s) => ((completions = s.docs), emit()),
        fail,
      ),
      onSnapshot(
        query(collection(pair, 'pulses'), orderBy('sentAt', 'desc'), limit(10)),
        (s) => ((pulses = s.docs), emit()),
        fail,
      ),
    ];
  }

  // ---- pairing --------------------------------------------------------------------------------

  async createPair(name: string): Promise<string> {
    const uid = await this.uid();
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = String(100000 + Math.floor(Math.random() * 900000));
      const pairRef = doc(collection(this.db, 'pairs'));
      const codeRef = doc(this.db, 'codes', code);
      const created = await runTransaction(this.db, async (tx) => {
        if ((await tx.get(codeRef)).exists()) return false;
        tx.set(codeRef, { pairId: pairRef.id, createdBy: uid, createdAt: Date.now() });
        tx.set(pairRef, {
          code,
          members: [uid],
          names: { [uid]: name },
          colors: { [uid]: 0 },
          createdAt: Date.now(),
        });
        tx.set(this.userRef(uid), { pairId: pairRef.id }, { merge: true });
        return true;
      });
      if (created) {
        void this.publishToken();
        return code;
      }
    }
    throw new Error('Could not create a code, please try again');
  }

  async joinPair(code: string, name: string): Promise<void> {
    const uid = await this.uid();
    const clean = code.replace(/\D/g, '');
    if (clean.length !== 6) throw new Error('Enter the 6-digit code');

    const codeSnap = await getDoc(doc(this.db, 'codes', clean));
    const pairId = codeSnap.exists() ? (codeSnap.data().pairId as string | undefined) : undefined;
    if (!pairId) throw new Error('Code not found. Check it and try again.');
    const pair = this.pairRef(pairId);

    await runTransaction(this.db, async (tx) => {
      const members = ((await tx.get(pair)).data()?.members ?? []) as string[];
      if (!members.includes(uid)) {
        if (members.length >= 2) throw new Error('This code is already in use');
        tx.update(pair, {
          members: arrayUnion(uid),
          [`names.${uid}`]: name,
          [`colors.${uid}`]: 1,
        });
      }
      tx.set(this.userRef(uid), { pairId }, { merge: true });
    });
    void this.publishToken();
  }

  async leavePair(): Promise<void> {
    const uid = await this.uid();
    const pairId = await this.pairIdOf(uid);
    const batch = writeBatch(this.db);
    batch.update(this.pairRef(pairId), { members: arrayRemove(uid), [`tokens.${uid}`]: null });
    batch.delete(this.userRef(uid));
    await batch.commit();
  }

  // ---- habits, progress, pulses ---------------------------------------------------------------

  async addHabit(draft: HabitDraft): Promise<void> {
    const uid = await this.uid();
    const pairId = await this.pairIdOf(uid);
    if (!draft.title.trim()) throw new Error('Give the habit a name');
    await addDoc(collection(this.pairRef(pairId), 'habits'), {
      detail: '',
      kind: 'check',
      target: 1,
      unit: '',
      days: [0, 1, 2, 3, 4, 5, 6],
      reminders: [],
      scope: 'shared',
      ownerUid: '',
      ...draftFields(draft),
      createdOn: isoDate(),
      order: Date.now(),
    });
  }

  async updateHabit(habitId: string, draft: HabitDraft): Promise<void> {
    const uid = await this.uid();
    const pairId = await this.pairIdOf(uid);
    const fields = draftFields(draft);
    if (Object.keys(fields).length === 0) return;
    await updateDoc(doc(this.pairRef(pairId), 'habits', habitId), fields);
  }

  async removeHabit(habitId: string): Promise<void> {
    const uid = await this.uid();
    const pairId = await this.pairIdOf(uid);
    await deleteDoc(doc(this.pairRef(pairId), 'habits', habitId));
  }

  async setProgress(habitId: string, date: string, count: number): Promise<void> {
    const uid = await this.uid();
    const pairId = await this.pairIdOf(uid);
    const pair = this.pairRef(pairId);
    const ref = doc(pair, 'completions', `${date}_${habitId}_${uid}`);
    const n = Math.max(0, Math.round(count));

    if (n <= 0) {
      await deleteDoc(ref);
      return;
    }
    await setDoc(ref, { habitId, uid, date, at: Date.now(), count: n });

    // Tell the partner only when the habit is actually finished, not on every sip.
    const habitSnap = await getDoc(doc(pair, 'habits', habitId));
    const habit = normalizeHabit({ id: habitId, ...(habitSnap.data() as Partial<Habit> | undefined) });
    if (n < habit.target) return;
    const title = habit.title || 'a habit';
    void this.notifyPartner(pairId, uid, (name) => ({
      title: `${name} finished ${title}`,
      body: 'Your turn. Hold your ring.',
      data: { kind: 'partner', habitId },
    }));
  }

  // ---- push -----------------------------------------------------------------------------------

  async setPushToken(token: string): Promise<void> {
    const uid = await this.uid();
    // Kept on the user document too, so a re-pair does not lose it.
    await setDoc(this.userRef(uid), { pushToken: token }, { merge: true });
    const pairId = await this.pairIdOf(uid);
    await updateDoc(this.pairRef(pairId), { [`tokens.${uid}`]: token });
  }

  async pushStatus(): Promise<{ mine: boolean; partner: boolean }> {
    const uid = await this.uid();
    const pairId = await this.pairIdOf(uid);
    const data = (await getDoc(this.pairRef(pairId))).data();
    const tokens = (data?.tokens ?? {}) as Record<string, string | undefined>;
    const partnerUid = ((data?.members ?? []) as string[]).find((m) => m !== uid);
    return { mine: !!tokens[uid], partner: !!(partnerUid && tokens[partnerUid]) };
  }

  /** The one button that answers "would a nudge actually reach them?" without guessing. */
  async testPartnerPush(): Promise<PushReport> {
    const uid = await this.uid();
    const pairId = await this.pairIdOf(uid);
    await this.notifyPartner(pairId, uid, (name) => ({
      title: `Test from ${name}`,
      body: 'If you can read this, nudges work.',
      data: { kind: 'test' },
    }));
    return this.report ?? { at: Date.now(), ok: false, detail: 'No result from the push service.' };
  }

  /** Re-publishes the token kept on the user document into the pair, after pairing. */
  private async publishToken(): Promise<void> {
    try {
      const uid = await this.uid();
      const snap = await getDoc(this.userRef(uid));
      const token = snap.exists() ? (snap.data().pushToken as string | undefined) : undefined;
      if (token) await this.setPushToken(token);
    } catch {
      /* best effort */
    }
  }

  /** Sends a push to the partner through Expo's service and remembers what came back. */
  private async notifyPartner(
    pairId: string,
    uid: string,
    message: (myName: string) => { title: string; body: string; data?: Record<string, unknown> },
  ): Promise<void> {
    try {
      const data = (await getDoc(this.pairRef(pairId))).data();
      const partnerUid = ((data?.members ?? []) as string[]).find((m) => m !== uid);
      const token = partnerUid ? (data?.tokens?.[partnerUid] as string | undefined) : undefined;
      if (!token) {
        this.report = {
          at: Date.now(),
          ok: false,
          detail: "Your partner's phone has not registered for notifications yet.",
        };
        return;
      }
      const m = message(String(data?.names?.[uid] ?? 'Your partner'));
      this.report = await sendExpoPush({
        to: token,
        title: m.title,
        body: m.body,
        channelId: CHANNEL_PARTNER,
        data: m.data,
      });
    } catch (e) {
      this.report = { at: Date.now(), ok: false, detail: describe(e) };
    }
  }

  async sendPulse(): Promise<void> {
    const uid = await this.uid();
    const pairId = await this.pairIdOf(uid);
    const pair = this.pairRef(pairId);
    const members = ((await getDoc(pair)).data()?.members ?? []) as string[];
    const toUid = members.find((m) => m !== uid);
    if (!toUid) throw new Error('No partner yet');
    await addDoc(collection(pair, 'pulses'), { fromUid: uid, toUid, sentAt: Date.now() });
    void this.notifyPartner(pairId, uid, (name) => ({
      title: `${name} is thinking of you`,
      body: 'A pulse, just for you.',
      data: { kind: 'pulse' },
    }));
  }
}

function build(
  uid: string,
  pairId: string,
  pair: DocumentData,
  habitDocs: QueryDocumentSnapshot[],
  completionDocs: QueryDocumentSnapshot[],
  pulseDocs: QueryDocumentSnapshot[],
): Session {
  const members: string[] = pair.members ?? [];
  const names: Record<string, string> = pair.names ?? {};
  const colors: Record<string, number> = pair.colors ?? {};
  const member = (u: string): Member => ({
    uid: u,
    name: names[u] ?? 'Partner',
    colorIndex: colors[u] === 1 ? 1 : 0,
  });

  const me = member(uid);
  const partnerUid = members.find((m) => m !== uid);

  const habits: Habit[] = habitDocs
    .map((d) => normalizeHabit({ id: d.id, ...(d.data() as Partial<Habit>) }))
    .sort((a, b) => a.order - b.order);

  const completions: Completion[] = completionDocs.map((d) => {
    const x = d.data();
    return {
      habitId: String(x.habitId),
      uid: String(x.uid),
      date: String(x.date),
      at: Number(x.at ?? 0),
      // Documents written by the first version have no count: one write meant "done".
      count: Math.max(1, Number(x.count ?? 1)),
    };
  });

  const pulses: Pulse[] = pulseDocs.map((d) => {
    const x = d.data();
    return { id: d.id, fromUid: String(x.fromUid), toUid: String(x.toUid), sentAt: Number(x.sentAt ?? 0) };
  });

  const state: PairState = {
    pairId,
    me,
    partner: partnerUid ? member(partnerUid) : null,
    // Only worth showing while there is still a seat to fill.
    code: partnerUid ? '' : String(pair.code ?? ''),
    habits,
    completions,
    pulses,
  };
  return { kind: 'paired', pair: state };
}
