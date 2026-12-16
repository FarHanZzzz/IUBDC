const local = "http://127.0.0.1:8799/";
export let deviceAI = false;
let gatewayVoice = false;
export async function connectDevice(manual = false) {
  if (!manual && localStorage.getItem("iubdc.voice") !== "local")
    return false;
  try {
    const response = await fetch(local + "health", {
      signal: AbortSignal.timeout(manual ? 5500 : 1500),
      cache: "no-store",
    });
    deviceAI =
      response.ok && ((await response.json()) as { ai?: boolean }).ai === true;
  } catch {
    deviceAI = false;
  }
  if (deviceAI) localStorage.setItem("iubdc.voice", "local");
  else localStorage.removeItem("iubdc.voice");
  return deviceAI;
}
type Results = {
  "": {
    ai: boolean;
    voice?: boolean;
    briefReady?: boolean;
    googleAuth?: boolean;
    ice: RTCIceServer[];
  };
  club: import("./Club").Club;
  read: { answer?: string; offer: string };
  offer: unknown;
  discard: unknown;
  answer: unknown;
  roomOpen: {
    ok: boolean;
    spectators?: { id: string; offer: string }[];
    roster?: Record<string, { uid: string; name: string }>;
  };
  roomSync: {
    ok: boolean;
    spectators?: { id: string; offer: string }[];
    roster?: Record<string, { uid: string; name: string }>;
  };
  roomClose: { ok: boolean };
  roomJoin: { invite?: string; memberUrl?: string; slot?: number; side?: number };
  roomSlot: {
    ok: boolean;
    roster: Record<string, { uid: string; name: string }>;
    names: Record<string, string>;
  };
  watchOffer: { ok: boolean };
  watchRead: { answer: string | null };
  watchAnswer: { ok: boolean };
  brief: {
    brief: import("./api/brief").MotionBrief;
    cached: boolean;
    created: string;
    key: string;
  };
  briefFeedback: { ok: boolean };
} & Record<
  "analysis" | "reaction" | "speech" | "judge" | "transcribe",
  { text: string }
>;
export async function api<K extends keyof Results>(
  task: K,
  payload?: unknown,
): Promise<Results[K]> {
  const useDevice =
    deviceAI &&
    ["speech", "judge", "transcribe", "reaction", "analysis"].includes(task);
  const r = await fetch(
    useDevice ? local + task : "/api" + (task ? "?task=" + task : ""),
    payload
      ? {
          method: "POST",
          signal: AbortSignal.timeout(useDevice ? 165000 : 60000),
          headers: {
            "x-floorline": "room",
            ...(payload instanceof FormData
              ? {}
              : { "Content-Type": "application/json" }),
          },
          body: payload instanceof FormData ? payload : JSON.stringify(payload),
        }
      : { cache: "no-store" },
  );
  if (!r.headers.get("content-type")?.includes("json"))
    throw Error("The room service is unavailable.");
  const value = (await r.json()) as Results[K] & { error?: string };
  if (!r.ok) throw Error(value.error || "Could not reach the room.");
  if (task === "") {
    const cfg = value as unknown as Results[""];
    gatewayVoice = cfg.voice ?? cfg.ai;
  }
  return value;
}
export function storage(
  key: string,
  value?: Blob | null,
): Promise<Blob | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("floorline", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("clips");
    open.onerror = () => reject(Error("Audio storage is unavailable."));
    open.onsuccess = () => {
      const db = open.result,
        tx = db.transaction(
          "clips",
          value === undefined ? "readonly" : "readwrite",
        ),
        clips = tx.objectStore("clips");
      const op =
        value === undefined
          ? clips.get(key)
          : value === null
            ? clips.delete(key)
            : clips.put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve(op.result as Blob);
      };
      tx.onabort = () => {
        db.close();
        reject(
          Error("Browser storage full. Free space before recording again."),
        );
      };
    };
  });
}

export type Seat = "opponent" | "judge";
export class Link {
  pc: RTCPeerConnection;
  channel?: RTCDataChannel;
  incoming = new MediaStream();
  relay = new MediaStream();
  judgeVideo = new MediaStream();
  tracks: RTCRtpTransceiver[] = [];
  closed = false;
  constructor(
    public seat: Seat,
    public host: boolean,
    ice: RTCIceServer[],
    public event: (type: string, data?: any) => void,
  ) {
    this.pc = new RTCPeerConnection({ iceServers: ice });
    this.pc.ontrack = (e) => {
      const mid = Number(e.transceiver.mid);
      const target =
        (this.seat === "opponent" && mid === 2) || mid === 4
          ? this.judgeVideo
          : mid >= 2
            ? this.relay
            : this.incoming;
      target.addTrack(e.track);
      e.track.onunmute = () => event("track");
      event("track");
    };
    this.pc.onconnectionstatechange = () => {
      if (
        ["failed", "closed", "disconnected"].includes(
          this.pc.connectionState,
        ) &&
        !this.closed
      )
        event("lost");
    };
    this.pc.ondatachannel = (e) => this.wire(e.channel);
  }
  get ready() {
    return this.channel?.readyState === "open";
  }
  wire(channel: RTCDataChannel) {
    this.channel = channel;
    channel.onopen = () => this.event("open");
    channel.onmessage = (e) => {
      try {
        this.event("message", JSON.parse(e.data));
      } catch {}
    };
    channel.onclose = () => {
      if (!this.closed) this.event("lost");
    };
  }
  send(value: any) {
    if (this.ready) this.channel!.send(JSON.stringify(value));
  }
  async attach(stream: MediaStream, other?: MediaStream, judge?: MediaStream) {
    const tracks =
      this.seat === "opponent"
        ? [
            stream.getAudioTracks()[0],
            stream.getVideoTracks()[0],
            judge?.getVideoTracks()[0],
          ]
        : [
            stream.getAudioTracks()[0],
            stream.getVideoTracks()[0],
            other?.getAudioTracks()[0],
            other?.getVideoTracks()[0],
            judge?.getVideoTracks()[0],
          ];
    await Promise.all(
      this.tracks.map((t, i) =>
        t.direction === "recvonly"
          ? Promise.resolve()
          : t.sender.replaceTrack(tracks[i] || null),
      ),
    );
  }
  async gather(desc: RTCSessionDescriptionInit) {
    await this.pc.setLocalDescription(desc);
    if (this.pc.iceGatheringState !== "complete")
      await new Promise<void>((resolve) => {
        const wait = setTimeout(resolve, 4500);
        this.pc.onicegatheringstatechange = () => {
          if (this.pc.iceGatheringState === "complete") {
            clearTimeout(wait);
            resolve();
          }
        };
      });
    return this.pc.localDescription!.sdp;
  }
  async invite() {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(24)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    for (const kind of this.seat === "judge"
      ? ["audio", "video", "audio", "video"]
      : ["audio", "video", "video"]) {
      this.tracks.push(
        this.pc.addTransceiver(kind, {
          direction: this.tracks.length >= 2 ? "sendonly" : "sendrecv",
        }),
      );
    }
    this.wire(this.pc.createDataChannel("floor"));
    const sdp = await this.gather(await this.pc.createOffer());
    await api("offer", { id, sdp });
    const poll = async () => {
      if (this.closed) return;
      try {
        const { answer } = await api("read", { id });
        if (this.closed) return;
        if (!answer) {
          setTimeout(poll, 2200);
          return;
        }
        await this.pc.setRemoteDescription({ type: "answer", sdp: answer });
        api("discard", { id }).catch(() => {});
      } catch {
        if (!this.closed) this.event("expired");
      }
    };
    setTimeout(poll, 2000);
    return location.origin + "/room#" + this.seat + "-" + id;
  }
  async join(id: string) {
    const { offer, answer } = await api("read", { id });
    if (answer) throw Error("This invitation has already been used.");
    await this.pc.setRemoteDescription({ type: "offer", sdp: offer });
    this.tracks = this.pc.getTransceivers();
    this.tracks.slice(0, 2).forEach((t) => (t.direction = "sendrecv"));
    await api("answer", {
      id,
      sdp: await this.gather(await this.pc.createAnswer()),
    });
  }
  async joinAsSpectator(roomId: string) {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(24)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    for (const kind of ["audio", "video", "audio", "video", "video"]) {
      this.tracks.push(this.pc.addTransceiver(kind, { direction: "recvonly" }));
    }
    const sdp = await this.gather(await this.pc.createOffer());
    await api("watchOffer", { id, roomId, sdp });
    const poll = async () => {
      if (this.closed) return;
      try {
        const { answer } = await api("watchRead", { id });
        if (this.closed) return;
        if (!answer) {
          setTimeout(poll, 1600);
          return;
        }
        await this.pc.setRemoteDescription({ type: "answer", sdp: answer });
      } catch {}
    };
    setTimeout(poll, 1400);
  }
  async answerSpectator(roomId: string, id: string, offerSdp: string) {
    await this.pc.setRemoteDescription({ type: "offer", sdp: offerSdp });
    this.tracks = this.pc.getTransceivers();
    this.tracks.forEach((t) => (t.direction = "sendonly"));
    const sdp = await this.gather(await this.pc.createAnswer());
    await api("watchAnswer", { id, roomId, sdp });
  }
  close() {
    this.closed = true;
    this.pc.close();
  }
}

let output: AudioContext | undefined;
let current: AudioBufferSourceNode | undefined;
let generation = 0;
export function unlockVoice() {
  output ??= new AudioContext();
  if (output.state === "suspended") void output.resume();
}
export function silence() {
  generation++;
  if (current) {
    current.stop();
    current = undefined;
  }
  window.speechSynthesis?.cancel();
}
export async function say(
  text: string,
  judge = false,
  onStart?: () => void,
  record?: (stream: MediaStream) => void,
) {
  silence();
  const id = generation;
  if (deviceAI || gatewayVoice) {
    unlockVoice();
    const parts = text.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g);
    const chunks: string[] = [];
    if (!deviceAI || !parts || parts.join("").trim() !== text.trim())
      chunks.push(text);
    else
      for (const p of parts) {
        if (!chunks.length || chunks[chunks.length - 1].length > 115)
          chunks.push(p);
        else chunks[chunks.length - 1] += p;
      }
    const prepare = async (input: string) => {
      const res = await fetch(deviceAI ? local + "voice" : "/api?task=voice", {
        method: "POST",
        headers: { "x-floorline": "room", "content-type": "application/json" },
        body: JSON.stringify({ text: input, judge }),
        signal: AbortSignal.timeout(75000),
      });
      if (!res.ok) throw Error("Voice service unavailable.");
      return output!.decodeAudioData(await res.arrayBuffer());
    };
    let next = prepare(chunks[0]);
    const capture = record ? output!.createMediaStreamDestination() : undefined;
    for (let n = 0; n < chunks.length; n++) {
      const buffer = await next;
      if (id !== generation) return;
      if (output!.state !== "running")
        throw Error("Enable audio to hear the speaker.");
      if (n === 0) {
        if (capture) record?.(capture.stream);
        onStart?.();
      }
      if (n + 1 < chunks.length) {
        next = prepare(chunks[n + 1]);
        next.catch(() => {});
      }
      const source = output!.createBufferSource();
      current = source;
      source.buffer = buffer;
      source.connect(output!.destination);
      if (capture) source.connect(capture);
      await new Promise<void>((resolve) => {
        source.onended = () => resolve();
        source.start();
      });
      if (id !== generation) return;
      current = undefined;
    }
    return;
  }
  onStart?.();
  return new Promise<void>((resolve, reject) => {
    if (!window.speechSynthesis)
      return reject(Error("Speech playback is unavailable."));
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = speechSynthesis
      .getVoices()
      .filter((v) => v.lang.startsWith("en"))
      .sort(
        (a, b) =>
          Number(/Natural|Neural|Premium/i.test(b.name)) -
          Number(/Natural|Neural|Premium/i.test(a.name)),
      );
    utterance.lang = "en-US";
    utterance.voice = voices[judge ? 1 : 0] || voices[0] || null;
    utterance.rate = judge ? 1 : 1.04;
    utterance.onend = () => resolve();
    utterance.onerror = () =>
      reject(
        Error("Voice playback stopped. Read the speech in the round log."),
      );
    speechSynthesis.speak(utterance);
  });
}
