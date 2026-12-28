// Lightweight Web Audio voice activity detector for Discord-style green speaking indicators

type TrackedSource = {
  streamId: string;
  trackId: string;
  source: MediaStreamAudioSourceNode;
  analyser: AnalyserNode;
  data: Uint8Array<ArrayBuffer>;
  lastLoudAt: number;
};

export class VoiceMonitor {
  private ctx?: AudioContext;
  private sources = new Map<string, TrackedSource>();
  private talking = new Set<string>();
  private timer?: number;

  constructor(private onChange: () => void) {}

  isTalking(uid?: string | null): boolean {
    return !!uid && this.talking.has(uid);
  }

  resume() {
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
  }

  sync(entries: Array<{ uid: string; stream?: MediaStream; enabled: boolean }>) {
    const wanted = new Map<string, { stream: MediaStream; track: MediaStreamTrack }>();
    for (const e of entries) {
      if (!e.enabled || !e.stream) continue;
      const track = e.stream
        .getAudioTracks()
        .find((t) => t.readyState === "live" && t.enabled);
      if (track) wanted.set(e.uid, { stream: e.stream, track });
    }

    // Remove stale sources
    let changed = false;
    for (const [uid, src] of this.sources.entries()) {
      const next = wanted.get(uid);
      if (!next || next.track.id !== src.trackId) {
        try {
          src.source.disconnect();
          src.analyser.disconnect();
        } catch {}
        this.sources.delete(uid);
        if (this.talking.delete(uid)) changed = true;
      }
    }

    // Add new sources
    if (wanted.size > 0 && typeof AudioContext !== "undefined") {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => {});
      }
      for (const [uid, { stream, track }] of wanted.entries()) {
        if (this.sources.has(uid)) continue;
        try {
          const single = new MediaStream([track]);
          const source = this.ctx.createMediaStreamSource(single);
          const analyser = this.ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.5;
          source.connect(analyser);
          this.sources.set(uid, {
            streamId: stream.id,
            trackId: track.id,
            source,
            analyser,
            data: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
            lastLoudAt: 0,
          });
        } catch {}
      }
    }

    if (this.sources.size > 0 && !this.timer) {
      this.timer = window.setInterval(() => this.sample(), 110);
    } else if (this.sources.size === 0 && this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }

    if (changed) this.onChange();
  }

  private sample() {
    if (!this.ctx || this.ctx.state !== "running") return;
    const now = Date.now();
    let changed = false;

    for (const [uid, src] of this.sources.entries()) {
      src.analyser.getByteTimeDomainData(src.data);
      let sum = 0;
      for (let i = 0; i < src.data.length; i++) {
        const v = (src.data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / src.data.length);
      if (rms > 0.022) src.lastLoudAt = now;
      const loud = now - src.lastLoudAt < 380;
      const was = this.talking.has(uid);
      if (loud && !was) {
        this.talking.add(uid);
        changed = true;
      } else if (!loud && was) {
        this.talking.delete(uid);
        changed = true;
      }
    }

    if (changed) this.onChange();
  }

  dispose() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    for (const src of this.sources.values()) {
      try {
        src.source.disconnect();
        src.analyser.disconnect();
      } catch {}
    }
    this.sources.clear();
    this.talking.clear();
    void this.ctx?.close().catch(() => {});
    this.ctx = undefined;
  }
}
