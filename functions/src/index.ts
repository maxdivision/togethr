/**
 * Togethr's notification sender.
 *
 * Android will not let one phone wake another: once the app is closed, nothing of ours runs on that
 * device, so the only channel that reaches it is FCM. These functions run inside the Firebase
 * project, where the Admin SDK authenticates itself from the runtime, so no service-account key has
 * to be downloaded or uploaded anywhere.
 *
 * Sending from here rather than from the acting phone is also simply more reliable: a nudge sent as
 * its sender locks the screen used to be cut off mid-request.
 */
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';

initializeApp();
const db = getFirestore();

/**
 * A Firestore trigger has to live in the same place as the database it watches, or the deploy is
 * refused with "trigger location must match database location". The Firebase console shows the
 * database's location under Firestore Database > ⚙ > Location; if it is not europe-west1, deploy with
 * that location instead, e.g.
 *
 *   TOGETHR_FUNCTIONS_REGION=us-central1 npx firebase deploy --only functions
 */
const REGION = process.env.TOGETHR_FUNCTIONS_REGION ?? 'europe-west1';

type PairDoc = {
  members?: string[];
  names?: Record<string, string>;
  fcmTokens?: Record<string, string>;
};

/** Everything needed to address one person's phone. */
async function recipient(pairId: string, toUid: string) {
  const snap = await db.doc(`pairs/${pairId}`).get();
  const pair = (snap.data() ?? {}) as PairDoc;
  const token = pair.fcmTokens?.[toUid];
  return { token, names: pair.names ?? {}, members: pair.members ?? [] };
}

/**
 * Records what happened, so the app can show it on its Notifications screen. Without this the phone
 * that pressed Nudge has no way of knowing whether the other phone was reached.
 */
async function record(pairId: string, toUid: string, ok: boolean, detail: string) {
  try {
    await db.doc(`pairs/${pairId}`).set(
      { deliveries: { [toUid]: { at: Date.now(), ok, detail } } },
      { merge: true },
    );
  } catch (e) {
    logger.warn('could not record delivery', { pairId, toUid, error: String(e) });
  }
}

/** A dead token is normal (reinstall, cleared data): drop it so we stop trying. */
async function send(
  pairId: string,
  toUid: string,
  token: string,
  title: string,
  body: string,
  data: Record<string, string>,
) {
  try {
    await getMessaging().send({
      token,
      notification: { title, body },
      data,
      android: {
        priority: 'high',
        notification: {
          channelId: 'partner',
          priority: 'high',
          defaultSound: true,
          defaultVibrateTimings: true,
        },
      },
    });
    logger.info('sent', { pairId, toUid, title });
    await record(pairId, toUid, true, 'Delivered to the phone by FCM.');
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (code.includes('registration-token-not-registered') || code.includes('invalid-argument')) {
      await db.doc(`pairs/${pairId}`).update({ [`fcmTokens.${toUid}`]: null });
      logger.warn('dropped a dead token', { pairId, toUid, code });
      await record(pairId, toUid, false, 'That phone is no longer registered; it needs to open Togethr once.');
      return;
    }
    logger.error('send failed', { pairId, toUid, code, error: String(e) });
    await record(pairId, toUid, false, code || String(e));
    throw e;
  }
}

/** A nudge: one person pressing the button on the dashboard or the home-screen widget. */
export const onPulse = onDocumentCreated(
  { document: 'pairs/{pairId}/pulses/{pulseId}', region: REGION },
  async (event) => {
    const pulse = event.data?.data() as { fromUid?: string; toUid?: string; kind?: string } | undefined;
    if (!pulse?.toUid || !pulse.fromUid) return;
    const { pairId } = event.params;
    const { token, names } = await recipient(pairId, pulse.toUid);
    if (!token) {
      await record(pairId, pulse.toUid, false, "That phone has not registered for notifications yet.");
      return logger.warn('no token for recipient', { pairId, toUid: pulse.toUid });
    }

    const from = names[pulse.fromUid] ?? 'Your partner';
    const test = pulse.kind === 'test';
    await send(
      pairId,
      pulse.toUid,
      token,
      test ? `Test from ${from}` : `${from} nudged you`,
      test ? 'If you can read this, nudges work.' : 'They are waiting on you to close the day.',
      { kind: test ? 'test' : 'pulse', pairId },
    );
  },
);

/** "Your partner finished <habit>" — only when the habit is actually complete, not on every step. */
export const onCompletion = onDocumentWritten(
  { document: 'pairs/{pairId}/completions/{completionId}', region: REGION },
  async (event) => {
    const after = event.data?.after?.data() as
      | { habitId?: string; uid?: string; count?: number; date?: string }
      | undefined;
    if (!after?.habitId || !after.uid) return;
    const before = event.data?.before?.data() as { count?: number } | undefined;

    const { pairId } = event.params;
    const habitSnap = await db.doc(`pairs/${pairId}/habits/${after.habitId}`).get();
    if (!habitSnap.exists) return;
    const habit = habitSnap.data() as { title?: string; target?: number; scope?: string } | undefined;
    const target = Math.max(1, Number(habit?.target ?? 1));

    const was = Number(before?.count ?? 0);
    const now = Number(after.count ?? 0);
    // Only the step that crosses the finish line, so a 5-glass day notifies once.
    if (now < target || was >= target) return;

    const { members, names } = await recipient(pairId, after.uid);
    const toUid = members.find((m) => m !== after.uid);
    if (!toUid) return;
    const { token } = await recipient(pairId, toUid);
    if (!token) {
      await record(pairId, toUid, false, "That phone has not registered for notifications yet.");
      return logger.warn('no token for partner', { pairId, toUid });
    }

    const who = names[after.uid] ?? 'Your partner';
    const what = habit?.title ?? 'a habit';

    /**
     * A personal habit is nobody else's to close, so it is still worth hearing about — that is the
     * quiet support the pair is for — but telling someone it is their turn would be a lie. A shared
     * one is owed by both, and the partner may already have closed it, in which case saying "your
     * turn" is equally wrong; the mirror document is the only way to know.
     */
    let body: string;
    if (habit?.scope === 'mine') {
      body = 'Their own habit, closed for today.';
    } else {
      let theirs = 0;
      if (after.date) {
        const mirror = await db
          .doc(`pairs/${pairId}/completions/${after.date}_${after.habitId}_${toUid}`)
          .get();
        theirs = Number((mirror.data() as { count?: number } | undefined)?.count ?? 0);
      }
      body = theirs >= target ? 'That is both of you. The day holds.' : 'Your turn. Hold your ring.';
    }

    await send(pairId, toUid, token, `${who} finished ${what}`, body, {
      kind: 'partner',
      pairId,
      habitId: after.habitId,
    });
  },
);
