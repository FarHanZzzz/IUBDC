"use client";

/**
 * Whisper-light Web Audio ASMR UI Sound Engine for IUBDC.
 * Zero external audio files, zero network cost, warm low-pass filtered sine &
 * soft harmonic envelopes modeled after glass droplets, wooden pebbles, linen brushes, and harp chimes.
 */

const STORAGE_KEY = "iubdc.uiSounds.muted";

let ctx: AudioContext | null = null;
let warmBus: BiquadFilterNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let lastExplicitAt = 0;

function markExplicit() {
  lastExplicitAt = performance.now();
}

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
      warmBus.frequency.value = 2100;
      warmBus.Q.value = 0.6;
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
    attack = 0.014,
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
 * Silky filtered air/linen brush whisper for swiping/clearing notifications.
 */
function softBrush(
  ac: AudioContext,
  out: AudioNode,
  startAt: number,
  duration: number,
  gain: number,
  startFreq = 1200,
  endFreq = 460,
) {
  if (!noiseBuf || noiseBuf.sampleRate !== ac.sampleRate) {
    const len = Math.floor(ac.sampleRate * 0.4);
    noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Smooth pink-like velvet filtering
      last = (last + 0.06 * white) / 1.06;
      data[i] = last * 3.2;
    }
  }
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  const bp = ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(startFreq, startAt);
  bp.frequency.exponentialRampToValueAtTime(endFreq, startAt + duration);
  bp.Q.value = 1.1;

  const amp = ac.createGain();
  amp.gain.setValueAtTime(0.0001, startAt);
  amp.gain.linearRampToValueAtTime(gain, startAt + duration * 0.25);
  amp.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  src.connect(bp);
  bp.connect(amp);
  amp.connect(out);
  src.start(startAt);
  src.stop(startAt + duration + 0.02);
}

/**
 * Following someone: soft rising crystal water-droplet double chime (D5 -> A5).
 */
export function playFollow() {
  markExplicit();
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
  markExplicit();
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
 * Receiving a notification (announcement / availability alert): soothing kalimba bell (E5 -> B5).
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
 * Swiping or dismissing a single notification: silky linen glide + soft descending pebble.
 */
export function playDismiss() {
  markExplicit();
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.003;
  softBrush(b.ac, b.out, t, 0.14, 0.035, 1300, 480);
  softTone(b.ac, b.out, {
    freq: 510,
    endFreq: 320,
    startAt: t + 0.01,
    attack: 0.01,
    decay: 0.12,
    gain: 0.028,
  });
}

/**
 * Clearing all notifications: smooth cascading paper sweep + gentle three-drop fade.
 */
export function playClearAll() {
  markExplicit();
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.004;
  softBrush(b.ac, b.out, t, 0.24, 0.042, 1450, 380);
  [659.25, 523.25, 392.0].forEach((freq, i) => {
    softTone(b.ac, b.out, {
      freq,
      startAt: t + i * 0.045,
      attack: 0.012,
      decay: 0.18,
      gain: 0.03 - i * 0.004,
      shimmer: 0.12,
    });
  });
}

/**
 * Opening the notification bell: delicate airy crystal tap.
 */
export function playBellOpen() {
  markExplicit();
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.003;
  softTone(b.ac, b.out, {
    freq: 740,
    endFreq: 987.77,
    startAt: t,
    attack: 0.008,
    decay: 0.11,
    gain: 0.028,
    shimmer: 0.18,
  });
}

/**
 * Primary CTA / submit / action button: warm soothing marimba amber pluck.
 */
export function playPrimaryTap() {
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.002;
  softTone(b.ac, b.out, {
    freq: 440,
    endFreq: 554.37,
    startAt: t,
    attack: 0.007,
    decay: 0.095,
    gain: 0.038,
    type: "triangle",
    shimmer: 0.14,
  });
}

/**
 * Navigation links, tabs, and filter pills: soft warm wooden page-tap.
 */
export function playNavTap() {
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.002;
  softTone(b.ac, b.out, {
    freq: 392,
    endFreq: 285,
    startAt: t,
    attack: 0.005,
    decay: 0.045,
    gain: 0.028,
  });
}

/**
 * Checkboxes, toggles, accordions (<summary>), selects: crisp gentle water-droplet tick.
 */
export function playToggleTick() {
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.002;
  softTone(b.ac, b.out, {
    freq: 620,
    endFreq: 784,
    startAt: t,
    attack: 0.005,
    decay: 0.052,
    gain: 0.028,
    shimmer: 0.1,
  });
}

/**
 * Close modal, cancel, sign out, delete/danger button: soft muted velvet descending release.
 */
export function playSoftClose() {
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.002;
  softTone(b.ac, b.out, {
    freq: 340,
    endFreq: 220,
    startAt: t,
    attack: 0.006,
    decay: 0.085,
    gain: 0.032,
  });
}

/**
 * Whisper-light tactile pebble / wooden tap for general buttons & interactive cards.
 */
export function playClick() {
  markExplicit();
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.002;
  softTone(b.ac, b.out, {
    freq: 495,
    endFreq: 315,
    startAt: t,
    attack: 0.005,
    decay: 0.042,
    gain: 0.03,
  });
}

/**
 * Delicate soft pluck for bookmarking / copying a motion or prep sheet.
 */
export function playBookmark() {
  markExplicit();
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
 * Warm velvet resolution chord for saving schedules, profiles, claiming seats, or announcements.
 */
export function playSuccess() {
  markExplicit();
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

/**
 * Contextual global click sound dispatcher: picks a soothing ASMR sound
 * tailored to the button/link role without double-firing on explicit sounds.
 */
export function playContextualClick(target: EventTarget | null) {
  if (!(target instanceof Element) || !isUiSoundEnabled()) return;
  if (performance.now() - lastExplicitAt < 65) return;

  const el = target.closest<HTMLElement>(
    'button, a[href], summary, [role="button"], [role="tab"], input[type="checkbox"], input[type="radio"], select',
  );
  if (!el) return;
  if (el.getAttribute("data-sound") === "none") return;
  if (
    (el instanceof HTMLButtonElement ||
      el instanceof HTMLInputElement ||
      el instanceof HTMLSelectElement) &&
    el.disabled
  ) {
    return;
  }

  const tag = el.tagName;
  const cls = typeof el.className === "string" ? el.className : "";
  const aria = (el.getAttribute("aria-label") || "").toLowerCase();
  const text = (el.textContent || "").trim().toLowerCase();

  // Notification bell
  if (cls.includes("notifBtn")) {
    playBellOpen();
    return;
  }
  // Destructive / close / cancel / sign out / remove
  if (
    cls.includes("danger") ||
    aria.includes("close") ||
    aria.includes("delete") ||
    aria.includes("remove") ||
    text === "cancel" ||
    text === "sign out" ||
    text === "close" ||
    text === "×"
  ) {
    playSoftClose();
    return;
  }
  // Checkboxes, radios, accordions, selects
  if (
    tag === "SUMMARY" ||
    tag === "SELECT" ||
    (el instanceof HTMLInputElement &&
      (el.type === "checkbox" || el.type === "radio"))
  ) {
    playToggleTick();
    return;
  }
  // Filter pills, tabs, header/footer navigation links
  if (
    el.closest("header nav, footer, .toggle, .briefTabs") ||
    el.getAttribute("role") === "tab"
  ) {
    playNavTap();
    return;
  }
  // Primary CTA / submit / highlight actions
  if (
    cls.includes("greenBtn") ||
    cls.includes("primary") ||
    cls.includes("gold") ||
    cls.includes("navroom") ||
    cls.includes("heroPrimary") ||
    cls.includes("dirAnalyticsBtn") ||
    (el instanceof HTMLButtonElement && el.type === "submit")
  ) {
    playPrimaryTap();
    return;
  }
  // General secondary buttons, cards, links
  playClick();
}

const BELLS_STORAGE_KEY = "iubdc.debateBells.muted";

export function isBellsEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(BELLS_STORAGE_KEY) !== "1";
  } catch {
    return true;
  }
}

export function setBellsEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(BELLS_STORAGE_KEY, enabled ? "0" : "1");
  } catch {}
}

/**
 * Authentic parliamentary debate timekeeping bell:
 * 1 strike = 1:00 (POIs open) / 6:00 (protected time)
 * 2 strikes = 7:00 (or 4:00 AP reply) speech time complete
 * 3 strikes = +0:15 grace period ended
 */
export function playTimeBell(strikes: 1 | 2 | 3) {
  if (typeof window === "undefined" || !isBellsEnabled()) return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;
  try {
    if (!ctx) {
      ctx = new AudioCtx();
      warmBus = ctx.createBiquadFilter();
      warmBus.type = "lowpass";
      warmBus.frequency.value = 2800;
      warmBus.Q.value = 0.6;
      warmBus.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    const ac = ctx;
    const out = ac.destination;
    const base = ac.currentTime + 0.01;
    for (let k = 0; k < strikes; k++) {
      const startAt = base + k * 0.24;
      // Resonant brass bell fundamental + 2.756x bell partial
      softTone(ac, out, {
        freq: 880,
        startAt,
        attack: 0.004,
        decay: 0.72,
        gain: 0.14,
        type: "sine",
        shimmer: 0.35,
      });
      softTone(ac, out, {
        freq: 2425,
        startAt,
        attack: 0.003,
        decay: 0.34,
        gain: 0.045,
        type: "sine",
      });
    }
  } catch {}
}

/** Crisp raised-hand chime when an opposing speaker offers a POI. */
export function playPoiOffer() {
  markExplicit();
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.006;
  softTone(b.ac, b.out, {
    freq: 740,
    startAt: t,
    attack: 0.01,
    decay: 0.22,
    gain: 0.06,
    shimmer: 0.25,
  });
  softTone(b.ac, b.out, {
    freq: 987.77,
    startAt: t + 0.075,
    attack: 0.01,
    decay: 0.28,
    gain: 0.065,
    shimmer: 0.25,
  });
}

/** Gentle confirmation chord when the floor speaker accepts a POI. */
export function playPoiAccept() {
  markExplicit();
  const b = getBus();
  if (!b) return;
  const t = b.ac.currentTime + 0.006;
  softTone(b.ac, b.out, {
    freq: 523.25,
    startAt: t,
    attack: 0.01,
    decay: 0.25,
    gain: 0.055,
    shimmer: 0.2,
  });
  softTone(b.ac, b.out, {
    freq: 659.25,
    startAt: t + 0.055,
    attack: 0.01,
    decay: 0.32,
    gain: 0.058,
    shimmer: 0.2,
  });
}
