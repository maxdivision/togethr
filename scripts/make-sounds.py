#!/usr/bin/env python3
"""
Synthesises every sound the app plays, so they cannot drift apart.

They are all struck from the same two ingredients — a wooden body (a short noise burst through a
resonant band) and a bell (a few inharmonic partials over a slow decay) — tuned to one scale:
F#3 / A3 / C#4 / E4 / F#4 / A4. That is why a tick, a completed habit and a synchronised day sound
like the same instrument at three distances. Everything is quiet on purpose: the app is used in bed.

Run from the repository root:  python3 scripts/make-sounds.py

Needs NumPy and ffmpeg; it writes only into assets/sounds/.
"""
from __future__ import annotations

import subprocess
import wave
from pathlib import Path

import numpy as np

SR = 44100
OUT = Path("assets/sounds")

# One scale, so the whole app is in tune with itself.
F_SHARP3, A3, C_SHARP4, E4, F_SHARP4, A4 = 185.0, 220.0, 277.2, 329.6, 370.0, 440.0


def silence(seconds: float) -> np.ndarray:
    return np.zeros(int(SR * seconds), dtype=np.float64)


def env(n: int, attack: float, decay: float) -> np.ndarray:
    """Fast attack, exponential decay. Keeps every onset soft instead of clicking."""
    a = max(1, int(SR * attack))
    t = np.arange(n) / SR
    e = np.exp(-t / decay)
    e[:a] *= np.linspace(0.0, 1.0, a) ** 1.5
    return e


def bell(freq: float, seconds: float, decay: float, gain: float = 1.0, attack: float = 0.004) -> np.ndarray:
    """A struck metal bar: the fundamental plus two inharmonic partials that fade faster."""
    n = int(SR * seconds)
    t = np.arange(n) / SR
    tone = (
        1.00 * np.sin(2 * np.pi * freq * t) * env(n, attack, decay)
        + 0.34 * np.sin(2 * np.pi * freq * 2.76 * t) * env(n, attack, decay * 0.42)
        + 0.12 * np.sin(2 * np.pi * freq * 5.40 * t) * env(n, attack, decay * 0.22)
    )
    # A touch of detune underneath makes it breathe rather than sit still.
    tone += 0.18 * np.sin(2 * np.pi * (freq * 0.998) * t) * env(n, attack, decay)
    return tone * gain


def wood(freq: float, seconds: float, decay: float, gain: float = 1.0) -> np.ndarray:
    """A fingertip on a wooden body: filtered noise, no pitch to speak of."""
    n = int(SR * seconds)
    t = np.arange(n) / SR
    rng = np.random.default_rng(int(freq))
    noise = rng.standard_normal(n)
    # Two-pole resonator, applied by hand so the script needs nothing but NumPy.
    r, w = 0.986, 2 * np.pi * freq / SR
    b1, b2 = 2 * r * np.cos(w), -(r**2)
    out = np.zeros(n)
    for i in range(2, n):
        out[i] = noise[i] + b1 * out[i - 1] + b2 * out[i - 2]
    out /= np.max(np.abs(out)) or 1.0
    body = 0.55 * np.sin(2 * np.pi * freq * t) * env(n, 0.002, decay * 0.8)
    return (out * env(n, 0.001, decay) + body) * gain


def thud(freq: float, seconds: float, decay: float, gain: float = 1.0) -> np.ndarray:
    """A heartbeat's chest: a low sine that bends downward as it dies."""
    n = int(SR * seconds)
    t = np.arange(n) / SR
    sweep = freq * (1.0 - 0.28 * (t / seconds))
    phase = 2 * np.pi * np.cumsum(sweep) / SR
    return np.sin(phase) * env(n, 0.006, decay) * gain


def lay(canvas: np.ndarray, part: np.ndarray, at: float) -> np.ndarray:
    """Mixes a part into the canvas at a given offset, growing the canvas if needed."""
    start = int(SR * at)
    end = start + len(part)
    if end > len(canvas):
        canvas = np.concatenate([canvas, np.zeros(end - len(canvas))])
    canvas[start:end] += part
    return canvas


def finish(x: np.ndarray, peak_db: float) -> np.ndarray:
    """Normalise to a deliberate, quiet peak and fade the tail so nothing ends in a click."""
    x = x / (np.max(np.abs(x)) or 1.0) * (10 ** (peak_db / 20))
    fade = min(len(x), int(SR * 0.03))
    x[-fade:] *= np.linspace(1.0, 0.0, fade)
    return np.clip(x, -1.0, 1.0)


def write(name: str, x: np.ndarray, peak_db: float) -> None:
    x = finish(x, peak_db)
    wav = OUT / f"{name}.wav"
    with wave.open(str(wav), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes((x * 32767).astype("<i2").tobytes())
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-c:a", "aac", "-b:a", "96k", "-ac", "1",
         str(OUT / f"{name}.m4a")],
        check=True,
    )
    wav.unlink()
    size = (OUT / f"{name}.m4a").stat().st_size
    print(f"  {name}.m4a  {len(x) / SR:.2f}s  {size / 1024:.0f} KB")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    print("writing", OUT)

    # --- holding a ring: three weights, matching the haptic that escalates with progress ---
    for name, freq, gain in (("tick-light", 740.0, 0.55), ("tick-mid", 880.0, 0.75), ("tick-firm", 1046.5, 0.95)):
        write(name, wood(freq, 0.09, 0.022, gain), peak_db=-26)

    # --- a tap that confirms something small (soft) ---
    write("tap", lay(wood(A3 * 2, 0.16, 0.040), bell(A4, 0.22, 0.09, 0.35), 0.0), peak_db=-24)

    # --- a habit finished: one clear bell, a fifth underneath ---
    done = bell(F_SHARP4, 1.5, 0.42, 1.0)
    done = lay(done, bell(C_SHARP4, 1.6, 0.52, 0.40), 0.0)
    done = lay(done, wood(F_SHARP4 * 2, 0.10, 0.02, 0.35), 0.0)
    write("done", done, peak_db=-19)

    # --- a nudge arriving: lub-dub, lub-dub, on the haptic's own timing ---
    beat = silence(1.3)
    for at, f, g in ((0.0, 92.0, 0.9), (0.15, 74.0, 1.0), (0.62, 92.0, 0.7), (0.77, 74.0, 0.8)):
        beat = lay(beat, thud(f, 0.34, 0.085, g), at)
    write("pulse", beat, peak_db=-20)

    # --- the day closes with both of you in: a warm chord that keeps ringing ---
    chord = silence(2.6)
    for at, f, g in ((0.00, F_SHARP3, 0.75), (0.06, C_SHARP4, 0.62), (0.12, F_SHARP4, 0.55), (0.20, A4, 0.34)):
        chord = lay(chord, bell(f, 2.4, 1.05, g, attack=0.012), at)
    chord = lay(chord, wood(F_SHARP3 * 2, 0.14, 0.03, 0.3), 0.0)
    write("together", chord, peak_db=-17)

    # --- the card opens: four notes up, like a seal breaking ---
    rise = silence(1.4)
    for i, f in enumerate((A3, C_SHARP4, E4, A4)):
        rise = lay(rise, bell(f, 1.2, 0.30, 0.85 - i * 0.08), i * 0.085)
    write("reveal", rise, peak_db=-19)

    print("done")


if __name__ == "__main__":
    main()
