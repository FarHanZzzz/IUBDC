export const deviceAI = false;
export async function connectDevice() {
  return false;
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
  roomCreate: { ok: boolean; id: string; roomUrl: string };
  roomOpen: { ok: boolean; id: string; roomUrl: string };
  roomClose: { ok: boolean };
  roomJoin: { roomUrl?: string; invite?: string; memberUrl?: string; slot?: number; side?: number; role?: string };
  roomSlot: {
    ok: boolean;
    roster: Record<string, { uid: string; name: string }>;
    names: Record<string, string>;
  };
  roomControl: { ok: boolean; roster?: Record<string, { uid: string; name: string }>; mute_locked?: boolean };
  roomPulse: {
    closed?: boolean;
    kicked?: boolean;
    room?: any;
    myRole?: "judge" | "speaker" | "admin" | "audience" | "lobby";
    myLockedSide?: number;
    myLockedTeam?: number;
    forcedSpectator?: boolean;
    canControl?: boolean;
    canClose?: boolean;
    canShowCam?: boolean;
    myPrepNote?: string;
    allPrepNotes?: Record<string, string>;
    avatars?: Record<string, { has_avatar: boolean; avatar_v: number }>;
    peers?: Array<{
      peer_id: string;
      uid: string;
      display: string;
      club_role: string;
      room_role: string;
      mic: boolean;
      cam: boolean;
    }>;
    signals?: Array<{
      id: number;
      from_peer: string;
      kind: "offer" | "answer";
      sdp: string;
    }>;
    serverNow?: number;
  };
  roomLeavePeer: { ok: boolean };
  brief: {
    brief: import("./api/brief").MotionBrief;
    cached: boolean;
    created: string;
    key: string;
    quota?: { dailyLimit: number; used: number };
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
  const r = await fetch(
    "/api" + (task ? "?task=" + task : ""),
    payload
      ? {
          method: "POST",
          signal: AbortSignal.timeout(60000),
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
) {
  silence();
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
