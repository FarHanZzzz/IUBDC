"use client";

/**
 * Whisper-light Web Audio ASMR UI Sound Engine for IUBDC.
 * Zero external audio files, zero network cost, warm low-pass filtered sine &
 * soft harmonic envelopes modeled after glass droplets, wooden pebbles, and harp chimes.
 */

const STORAGE_KEY = "iubdc.uiSounds.muted";

let ctx: AudioContext | null = null;
let warmBus: BiquadFilterNode | null = null;

export function isUiSoundEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(STORAGE_KEY) !== "1";
  } catch {
    return true;
  }
}

export function setUiSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? "0" : "1");
  } catch {}
}

function getBus(): { ac: AudioContext; out: AudioNode } | null {
  if (typeof window === "undefined" || !isUiSoundEnabled()) return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    if (!ctx) {
      ctx = new AudioCtx();
      warmBus = ctx.createBiquadFilter();
      warmBus.type = "lowpass";
      warmBus.frequency.value = 2150;
      warmBus.Q.value = 0.65;
      warmBus.connect(ctx.destination);
    }
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    return { ac: ctx, out: warmBus! };
  } catch {
    return null;
  }
}

function softTone(
  ac: AudioContext,
  out: AudioNode,
  opts: {
    freq: number;
    endFreq?: number;
    startAt: number;
    attack?: number;
    decay: number;
    gain: number;
    type?: OscillatorType;
    shimmer?: number;
  },
) {
  const {
    freq,
    endFreq,
    startAt,
    attack = 0.016,
    decay,
    gain,
    type = "sine",
    shimmer = 0,
  } = opts;

  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, startAt + decay);
  }

  amp.gain.setValueAtTime(0.0001, startAt);
  amp.gain.linearRampToValueAtTime(gain, startAt + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, startAt + attack + decay);

  osc.connect(amp);
  amp.connect(out);
  osc.start(startAt);
  osc.stop(startAt + attack + decay + 0.03);

  // Subtle octave shimmer for airy glass-droplet / harp ASMR feel
  if (shimmer > 0) {
    const over = ac.createOscillator();
    const oAmp = ac.createGain();
    over.type = "sine";
    over.frequency.setValueAtTime(freq * 2, startAt);
    oAmp.gain.setValueAtTime(0.0001, startAt);
    oAmp.gain.linearRampToValueAtTime(gain * shimmer, startAt + attack * 1.2);
    oAmp.gain.exponentialRampToValueAtTime(
      0.0001,
      startAt + attack + decay * 0.72,
    );
    over.connect(oAmp);
    oAmp.connect(out);
    over.start(startAt);
    over.stop(startAt + attack + decay * 0.75 + 0.02);
  }
}

/**
 * Following someone: soft rising crystal water-droplet double chime (D5 -> A5).
 */
export function playFollow() {
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.005;
  softTone(b.ac, b.out, {
    freq: 587.33,
    startAt: t,
    attack: 0.015,
    decay: 0.32,
    gain: 0.055,
    shimmer: 0.22,
  });
  softTone(b.ac, b.out, {
    freq: 880.0,
    startAt: t + 0.085,
    attack: 0.018,
    decay: 0.44,
    gain: 0.062,
    shimmer: 0.26,
  });
}

/**
 * Unfollowing / releasing a seat: gentle muted descending wood-drop (A4 -> E4).
 */
export function playUnfollow() {
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.005;
  softTone(b.ac, b.out, {
    freq: 440.0,
    startAt: t,
    attack: 0.012,
    decay: 0.17,
    gain: 0.038,
  });
  softTone(b.ac, b.out, {
    freq: 329.63,
    startAt: t + 0.065,
    attack: 0.014,
    decay: 0.23,
    gain: 0.034,
  });
}

/**
 * Being followed by someone: warm ascending glass-harp shimmer (C5 -> E5 -> G5 -> B5).
 */
export function playFollowedBy() {
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.01;
  const notes = [523.25, 659.25, 783.99, 987.77];
  notes.forEach((freq, idx) => {
    softTone(b.ac, b.out, {
      freq,
      startAt: t + idx * 0.07,
      attack: 0.02,
      decay: 0.48 + idx * 0.06,
      gain: 0.044 + (idx === notes.length - 1 ? 0.012 : 0),
      shimmer: 0.2,
    });
  });
}

/**
 * Receiving a notification (availability update / alert): soothing kalimba bell (E5 -> B5).
 */
export function playNotification() {
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.01;
  softTone(b.ac, b.out, {
    freq: 659.25,
    startAt: t,
    attack: 0.018,
    decay: 0.36,
    gain: 0.05,
    shimmer: 0.24,
  });
  softTone(b.ac, b.out, {
    freq: 987.77,
    startAt: t + 0.1,
    attack: 0.02,
    decay: 0.5,
    gain: 0.048,
    shimmer: 0.18,
  });
}

/**
 * Whisper-light tactile pebble / wooden tap for tabs, bells, toggles & secondary controls.
 */
export function playClick() {
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.002;
  softTone(b.ac, b.out, {
    freq: 520,
    endFreq: 310,
    startAt: t,
    attack: 0.005,
    decay: 0.042,
    gain: 0.032,
  });
}

/**
 * Delicate soft pluck for bookmarking / copying a motion or prep sheet.
 */
export function playBookmark() {
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.004;
  softTone(b.ac, b.out, {
    freq: 783.99,
    startAt: t,
    attack: 0.008,
    decay: 0.2,
    gain: 0.042,
    type: "triangle",
    shimmer: 0.15,
  });
}

/**
 * Warm velvet resolution chord for saving schedules, profiles, claiming seats, or brief ready.
 */
export function playSuccess() {
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.005;
  [349.23, 440.0, 523.25].forEach((freq, idx) => {
    softTone(b.ac, b.out, {
      freq,
      startAt: t + idx * 0.045,
      attack: 0.018,
      decay: 0.42,
      gain: 0.042,
      shimmer: 0.14,
    });
  });
}
