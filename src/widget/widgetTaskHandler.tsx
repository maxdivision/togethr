import React from 'react';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { FirebaseBackend } from '../backend/firebase';
import { isFirebaseConfigured } from '../backend/config';
import { buildSnapshot, type Snapshot } from '../domain/snapshot';
import { isoDate } from '../domain/streak';
import { loadSnapshot, saveSnapshot } from './store';
import { NUDGE_ACTION, TogethrWidget } from './TogethrWidget';

/** One live read from Firebase (first complete state), or null if offline / signed out / not paired. */
function fetchLive(timeoutMs: number): Promise<Snapshot | null> {
  if (!isFirebaseConfigured) return Promise.resolve(null);
  return new Promise((resolve) => {
    let unsub: (() => void) | undefined;
    const done = (s: Snapshot | null) => {
      clearTimeout(timer);
      unsub?.();
      resolve(s);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    try {
      unsub = new FirebaseBackend().subscribe((session) => {
        if (session.kind === 'paired') done(buildSnapshot(session.pair, isoDate()));
        else if (session.kind === 'unpaired' || session.kind === 'error') done(null);
      });
    } catch {
      done(null);
    }
  });
}

/** Sends the pulse the Nudge button on the widget asks for. Never throws. */
async function nudge(): Promise<void> {
  if (!isFirebaseConfigured) return;
  try {
    await new FirebaseBackend().sendPulse();
  } catch {
    /* no partner, offline, or signed out: the widget simply redraws */
  }
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const size = { width: props.widgetInfo.width, height: props.widgetInfo.height };

  const draw = async () => {
    const live = await fetchLive(9000);
    if (live) await saveSnapshot(live);
    props.renderWidget(<TogethrWidget snap={live ?? (await loadSnapshot())} size={size} />);
  };

  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      await draw();
      break;
    case 'WIDGET_CLICK':
      if (props.clickAction === NUDGE_ACTION) {
        // Draw straight away so the tap feels answered, then send and draw again.
        props.renderWidget(<TogethrWidget snap={await loadSnapshot()} size={size} />);
        await nudge();
        await draw();
      }
      break;
    default:
      break;
  }
}
