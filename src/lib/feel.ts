import * as Haptics from 'expo-haptics';
import * as sound from './sound';

/**
 * What an action feels like. Each function is one gesture of feedback: a vibration and the sound
 * that belongs to it, fired together so they can never fall out of step. Screens call these and
 * never reach for the vibration or the audio player themselves.
 *
 * Sound can be turned off in Notifications; the vibration stays either way.
 */

/** Never let a missing haptic engine (web, simulators, old devices) break the UI. */
function safe(fn: () => Promise<void> | void) {
  try {
    const r = fn();
    if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => {});
  } catch {
    /* no haptics available */
  }
}

/** Mechanical tick whose weight escalates with hold progress (0..1). */
export function tick(progress: number) {
  const style =
    progress < 0.34
      ? Haptics.ImpactFeedbackStyle.Light
      : progress < 0.7
        ? Haptics.ImpactFeedbackStyle.Medium
        : Haptics.ImpactFeedbackStyle.Rigid;
  safe(() => Haptics.impactAsync(style));
  sound.tick(progress);
}

/** A habit is finished: the ring is full. */
export function success() {
  safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
  sound.play('done');
}

/** Something small landed, or did not: a tap of acknowledgement. */
export function soft() {
  safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft));
  sound.play('tap');
}

/** Lub-dub, lub-dub. A nudge, sent or arriving. */
export function heartbeat() {
  const beat = (at: number, style: Haptics.ImpactFeedbackStyle) =>
    setTimeout(() => safe(() => Haptics.impactAsync(style)), at);
  beat(0, Haptics.ImpactFeedbackStyle.Medium);
  beat(150, Haptics.ImpactFeedbackStyle.Heavy);
  beat(620, Haptics.ImpactFeedbackStyle.Medium);
  beat(770, Haptics.ImpactFeedbackStyle.Heavy);
  sound.play('pulse'); // one file carries all four beats, on the same timing
}

/** Heavy resonant pulse: used for "Synchronized". */
export function resonance() {
  safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
  setTimeout(() => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)), 180);
  sound.play('together');
}

/** The sealed card opens. */
export function reveal() {
  safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
  sound.play('reveal');
}
