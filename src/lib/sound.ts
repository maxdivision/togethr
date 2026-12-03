import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

/**
 * The app's voice. Every cue is one short file from scripts/make-sounds.py, tuned to the same
 * scale, so the app sounds like one instrument rather than a pile of effects.
 *
 * Three rules it keeps:
 *  - It never overrides the phone. The audio mode leaves the iOS silent switch alone and mixes
 *    with whatever is already playing, so a cue never pauses someone's music.
 *  - It never blocks the UI. A missing codec, a web browser or a muted setting all end as silence,
 *    not as an error.
 *  - It can be turned off, and the choice survives a restart.
 */

const KEY = 'togethr.sound.v1';

const FILES = {
  tickLight: require('../../assets/sounds/tick-light.m4a'),
  tickMid: require('../../assets/sounds/tick-mid.m4a'),
  tickFirm: require('../../assets/sounds/tick-firm.m4a'),
  tap: require('../../assets/sounds/tap.m4a'),
  done: require('../../assets/sounds/done.m4a'),
  pulse: require('../../assets/sounds/pulse.m4a'),
  together: require('../../assets/sounds/together.m4a'),
  reveal: require('../../assets/sounds/reveal.m4a'),
} as const;

export type Cue = keyof typeof FILES;

/** How loud each cue sits against the others. The files are already quiet; this is the balance. */
const LEVEL: Record<Cue, number> = {
  tickLight: 0.5,
  tickMid: 0.65,
  tickFirm: 0.8,
  tap: 0.7,
  done: 0.9,
  pulse: 0.85,
  together: 1.0,
  reveal: 0.9,
};

/**
 * One player per cue, created on first use and kept for the life of the app. They are deliberately
 * never released: there are eight of them, they are a few kilobytes each, and recreating a player
 * per tap is what makes a sound arrive late.
 */
const players = new Map<Cue, AudioPlayer>();

let enabled = true;
let modeSet = false;

function player(cue: Cue): AudioPlayer | null {
  const existing = players.get(cue);
  if (existing) return existing;
  try {
    const made = createAudioPlayer(FILES[cue]);
    made.volume = LEVEL[cue];
    players.set(cue, made);
    return made;
  } catch {
    return null; // no audio engine here (web without codecs, an old simulator)
  }
}

/**
 * Loads the saved choice and warms the players up, so the first hold of a ring is not the one that
 * pays for decoding. Call it once while the app starts.
 */
export async function prime(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(KEY);
    enabled = saved !== 'off';
  } catch {
    /* keep the default */
  }
  if (!enabled) return;
  try {
    await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
    modeSet = true;
  } catch {
    /* an older build may not have the native module yet */
  }
  for (const cue of Object.keys(FILES) as Cue[]) player(cue);
}

export const isOn = () => enabled;

export async function setOn(on: boolean): Promise<void> {
  enabled = on;
  try {
    await AsyncStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* the setting is not worth an error */
  }
  if (on) void prime();
}

/** Plays a cue from its start. Overlapping calls restart it rather than stacking up. */
export function play(cue: Cue): void {
  if (!enabled) return;
  const p = player(cue);
  if (!p) return;
  try {
    if (!modeSet) {
      setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
      modeSet = true;
    }
    // seekTo resolves asynchronously; the rewind is only needed when the cue is still ringing, and
    // play() on an already-playing cue is harmless, so neither call is awaited.
    const rewound = p.seekTo(0) as unknown;
    if (rewound && typeof (rewound as Promise<void>).catch === 'function') {
      (rewound as Promise<void>).catch(() => {});
    }
    p.play();
  } catch {
    /* silence is an acceptable outcome */
  }
}

/** The tick under a held ring, getting firmer as the hold fills. Mirrors the haptic exactly. */
export function tick(progress: number): void {
  play(progress < 0.34 ? 'tickLight' : progress < 0.7 ? 'tickMid' : 'tickFirm');
}
