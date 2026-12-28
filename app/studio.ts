import { calculate, type Ballot } from "./score";
import {
  defaults,
  order,
  slotTeamIndex,
  speakerSlots,
  teamInfoFor,
  type ActivePoi,
  type PoiOffer,
  type Settings,
  type Speech,
  type Round,
  type TeamKey,
  type VetoState,
} from "./debate";
import { api, silence, storage } from "./media";
import { RoomMesh, type MeshPeer } from "./mesh";
import { playPoiAccept, playPoiOffer, playTimeBell } from "./sounds";
import { VoiceMonitor } from "./vad";

export type LocalRecMeta = {
  key: string;
  label: string;
  created: string;
  bytes: number;
};

export function getLocalRecordings(roundId: string): LocalRecMeta[] {
  try {
    const all = JSON.parse(localStorage.getItem("iubdc:localRecs") || "{}");
    return Array.isArray(all[roundId]) ? all[roundId] : [];
  } catch {
    return [];
  }
}

function saveLocalRecMeta(roundId: string, item: LocalRecMeta) {
  try {
    const all = JSON.parse(localStorage.getItem("iubdc:localRecs") || "{}");
    const list: LocalRecMeta[] = Array.isArray(all[roundId]) ? all[roundId] : [];
    all[roundId] = [item, ...list.filter((x) => x.key !== item.key)].slice(0, 12);
    localStorage.setItem("iubdc:localRecs", JSON.stringify(all));
  } catch {}
}

export type Phase =
  | "Lobby"
  | "Ready"
  | "Speaking"
  | "Preparing"
  | "Review"
  | "Complete"
  | "Prep";

const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Try again.";

export class Studio {
  c: Settings = { ...defaults };
  phase: Phase = "Lobby";
  i = 0;
  end = 0;
  started = 0;
  prepPausedRemaining = 0;
  log: Speech[] = [];
  verdict = "";
  ballot?: Ballot;
  poi = "";
  until = 0;
  poiOffers: PoiOffer[] = [];
  activePoi: ActivePoi | null = null;
  poiStats = { offered: 0, accepted: 0, declined: 0 };
  points = [0, 0];
  teamPoints: number[] = [0, 0];
  replySpeakers: { gov: 0 | 2; opp: 1 | 3 } = { gov: 0, opp: 1 };
  veto?: VetoState;
  reaction = "";
  highlights: NonNullable<Speech["highlights"]> = [];
  spoken = "";
  id = "";
  history: Round[] = [];
  saved: number[] = [];
  name = "You";
  myUid = "";
  notice = "";
  cloud = false;
  localVoice = false;
  serverAI = false;
  ice: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];

  // Server-authoritative live room state
  roomId = "";
  peerId = "";
  watchRequested = false;
  ownerUid = "";
  hostName = "";
  judgeUid: string | null = null;
  judgeName = "";
  myRoomRole: "judge" | "speaker" | "admin" | "audience" | "lobby" = "lobby";
  myLockedSide = -1;
  myLockedTeam = -1;
  forcedSpectator = false;
  canControl = false;
  canClose = false;
  canShowCam = true;
  muteLocked = false;
  kicked = false;
  roomClosed = false;
  roomLoaded = false;
  roster: Record<string, { uid: string; name: string }> = {};
  spectatorUids: string[] = [];
  peers: MeshPeer[] = [];
  avatars: Record<string, { has_avatar: boolean; avatar_v: number }> = {};
  prep = false;
  myPrepNote = "";
  allPrepNotes: Record<string, string> = {};
  judgePrepChannel: "all" | TeamKey = "all";

  // Media, mesh, voice activity & free local recording
  local?: MediaStream;
  mic = false;
  cam = false;
  mesh: RoomMesh;
  vad: VoiceMonitor;
  recording = false;
  recordStarted = 0;
  private recCtx?: AudioContext;
  private recNodes: MediaStreamAudioSourceNode[] = [];
  private recorder?: MediaRecorder;
  private recChunks: Blob[] = [];
  private recLabel = "";

  private serverOffset = 0;
  private hasServerOffset = false;
  private lastMuteSeq = -1;
  private lastPersonalMuteSeq = -1;
  private lastPrepFilterKey = "";
  private rawStarted = 0;
  private bellMarks = new Set<string>();
  private lastPoiOfferKey = "";
  private lastActivePoiKey = "";
  private pulseTimer?: number;
  private pulseInFlight = false;
  private needSignalFlush = false;
  private pulseFailures = 0;
  private pulseLoopActive = false;
  private signalFlushTimer?: number;
  private messageTimer?: number;
  private leftSent = false;
  disposed = false;

  constructor(public draw: () => void) {
    this.vad = new VoiceMonitor(() => this.draw());
    this.mesh = new RoomMesh(
      () => {
        this.syncVoiceMonitor();
        this.draw();
      },
      () => {
        if (this.pulseInFlight) {
          this.needSignalFlush = true;
          return;
        }
        clearTimeout(this.signalFlushTimer);
        this.signalFlushTimer = window.setTimeout(() => void this.pulse(), 90);
      },
    );
  }

  isTalking(uid?: string | null): boolean {
    return this.vad.isTalking(uid);
  }

  private syncVoiceMonitor() {
    const entries: Array<{ uid: string; stream?: MediaStream; enabled: boolean }> = [];
    if (this.myUid && this.local && this.mic && this.canUnmute) {
      entries.push({ uid: this.myUid, stream: this.local, enabled: true });
    }
    for (const p of this.peers) {
      if (p.uid === this.myUid) continue;
      const stream = this.mesh.getStream(p.peer_id);
      if (stream && p.mic && this.shouldHearPeer(p)) {
        entries.push({ uid: p.uid, stream, enabled: true });
      }
    }
    this.vad.sync(entries);
  }

  async startLocalRecording(label = "Full session audio") {
    if (this.recording) return;
    if (typeof MediaRecorder === "undefined") {
      throw Error("This browser does not support audio recording.");
    }
    this.recCtx ??= new AudioContext();
    if (this.recCtx.state === "suspended") await this.recCtx.resume();
    const dest = this.recCtx.createMediaStreamDestination();
    this.recNodes = [];
    const streams: MediaStream[] = [];
    if (this.local?.getAudioTracks().length) streams.push(this.local);
    for (const { stream } of this.mesh.allRemoteStreams(this.peerId)) {
      if (stream.getAudioTracks().length) streams.push(stream);
    }
    if (!streams.length) {
      throw Error("Turn on a microphone (or wait for an active speaker) before starting local recording.");
    }
    for (const st of streams) {
      try {
        const src = this.recCtx.createMediaStreamSource(st);
        src.connect(dest);
        this.recNodes.push(src);
      } catch {}
    }
    this.recChunks = [];
    this.recLabel = label;
    const rec = new MediaRecorder(dest.stream, { audioBitsPerSecond: 48000 });
    rec.ondataavailable = (e) => {
      if (e.data.size) this.recChunks.push(e.data);
    };
    this.recorder = rec;
    this.recording = true;
    this.recordStarted = Date.now();
    rec.start(1000);
    this.tell("Recording locally on your device (100% free — saved to History).");
    this.draw();
  }

  async stopLocalRecording(customLabel?: string) {
    if (!this.recording || !this.recorder) return;
    const rec = this.recorder;
    this.recorder = undefined;
    this.recording = false;
    await new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
      rec.stop();
    });
    for (const n of this.recNodes) {
      try {
        n.disconnect();
      } catch {}
    }
    this.recNodes = [];
    const blob = new Blob(this.recChunks, { type: rec.mimeType || "audio/webm" });
    this.recChunks = [];
    const keyTarget = this.id || this.roomId || "local-" + Date.now();
    const recKey = `rec:${keyTarget}:${Date.now()}`;
    if (blob.size > 0) {
      await storage(recKey, blob);
      saveLocalRecMeta(keyTarget, {
        key: recKey,
        label: customLabel || this.recLabel || "Session recording",
        created: new Date().toISOString(),
        bytes: blob.size,
      });
      this.tell("Recording saved free on this device — play or download anytime in History.");
    }
    this.draw();
  }

  get rounds() {
    return order(this.c.f, this.c.seconds);
  }
  get current() {
    return this.rounds[this.i] || this.rounds[0];
  }
  get active() {
    return this.phase === "Speaking";
  }
  get remaining() {
    if (this.phase === "Prep" && this.prepPausedRemaining > 0) {
      return this.prepPausedRemaining;
    }
    return Math.max(0, Math.ceil((this.end - Date.now()) / 1000));
  }
  get overtime() {
    if (!this.active || !this.end) return 0;
    const diff = Date.now() - this.end;
    return diff > 0 ? Math.floor(diff / 1000) : 0;
  }
  get prepPaused() {
    return this.phase === "Prep" && this.prepPausedRemaining > 0;
  }
  get elapsed() {
    if (!this.active || !this.started) return 0;
    return Math.max(0, Math.floor((Date.now() - this.started) / 1000));
  }
  get window() {
    return (
      this.active &&
      this.current.poi &&
      this.elapsed >= 60 &&
      this.remaining > 60
    );
  }
  replySlotForSide(side: 0 | 1): number {
    return side === 0
      ? this.replySpeakers.gov === 2
        ? 2
        : 0
      : this.replySpeakers.opp === 3
        ? 3
        : 1;
  }
  replyOwnerForSide(side: 0 | 1) {
    return this.roster[String(this.replySlotForSide(side))];
  }
  get isMyFloorTurn(): boolean {
    if (!this.myUid) return false;
    const t = this.current;
    if (!t) return false;
    if (t.role.includes("reply")) {
      const assigned = this.replyOwnerForSide(t.side as 0 | 1);
      if (assigned) return assigned.uid === this.myUid;
      const fallback = t.side === 0 ? ["0", "2"] : ["1", "3"];
      return fallback.some((k) => this.roster[k]?.uid === this.myUid);
    }
    const exact = this.roster[String(this.i)];
    if (exact) return exact.uid === this.myUid;
    return this.myTeam !== -1 && this.myTeam === slotTeamIndex(this.c.f, this.i);
  }
  get isJudge() {
    return !!this.myUid && this.judgeUid === this.myUid;
  }
  get isAudience() {
    return this.myRoomRole === "audience" || this.forcedSpectator;
  }
  get isAdminInRoom() {
    return this.myRoomRole === "admin";
  }
  get mySlots(): number[] {
    if (!this.myUid) return [];
    return Object.entries(this.roster)
      .filter(([, v]) => v.uid === this.myUid)
      .map(([k]) => Number(k))
      .sort((a, b) => a - b);
  }
  get mySide(): number {
    const first = this.mySlots[0];
    return first !== undefined ? first % 2 : this.myLockedSide;
  }
  get myTeam(): number {
    const first = this.mySlots[0];
    return first !== undefined
      ? slotTeamIndex(this.c.f, first)
      : this.myLockedTeam;
  }
  get myTeamInfo() {
    return this.myTeam >= 0 ? teamInfoFor(this.c.f, this.myTeam) : undefined;
  }
  get myTeamKey(): TeamKey | "" {
    return this.myTeamInfo?.key || "";
  }
  get canSendMedia() {
    return !this.isAudience && !this.roomClosed && !this.kicked;
  }
  get canUnmute() {
    return this.canSendMedia && (!this.muteLocked || this.canControl);
  }
  get inActiveRoom() {
    return (
      !!this.roomId &&
      this.roomLoaded &&
      !this.roomClosed &&
      !this.kicked &&
      this.phase !== "Complete"
    );
  }

  avatarUrl(uid?: string | null): string {
    if (!uid) return "";
    const info = this.avatars[uid];
    if (!info?.has_avatar) return "";
    return `/api?task=avatar&uid=${encodeURIComponent(uid)}&v=${info.avatar_v || 0}`;
  }

  sideOfUid(uid: string): number {
    const found = Object.entries(this.roster).find(([, v]) => v.uid === uid);
    return found ? Number(found[0]) % 2 : -1;
  }

  teamOfUid(uid: string): number {
    const found = Object.entries(this.roster).find(([, v]) => v.uid === uid);
    return found ? slotTeamIndex(this.c.f, Number(found[0])) : -1;
  }

  teamKeyOfUid(uid: string): TeamKey | "" {
    const t = this.teamOfUid(uid);
    return t >= 0 ? teamInfoFor(this.c.f, t)?.key || "" : "";
  }

  shouldHearPeer(peer: MeshPeer): boolean {
    if (this.phase !== "Prep") return true;
    // During Prep:
    // - BP: 4 strictly isolated breakout rooms (OG, OO, CG, CO) — one team can NEVER overhear another.
    // - AP: 2 strictly isolated breakout lobbies (Government, Opposition) — nobody can overhear.
    // - Judge, Moderator, Admin, Super Admin (canControl) can listen to ALL rooms or focus any single room!
    if (this.isAudience) return false;
    const peerTeam = this.teamOfUid(peer.uid);
    const peerTeamKey = this.teamKeyOfUid(peer.uid);
    const peerIsController =
      peer.uid === this.judgeUid || ["admin", "super"].includes(peer.club_role);
    if (this.canControl) {
      if (peerIsController) return true;
      if (this.judgePrepChannel === "all") return true;
      return peerTeamKey === this.judgePrepChannel;
    }
    if (peerIsController) return true;
    if (this.myTeam !== -1) return peerTeam === this.myTeam;
    return false;
  }

  private refreshPrepMeshFilter() {
    const key = [
      this.phase,
      this.c.f,
      this.myTeam,
      this.canControl ? this.judgePrepChannel : "u",
      this.peers
        .map((p) => `${p.peer_id}:${p.uid}:${this.teamOfUid(p.uid)}`)
        .join(","),
    ].join("|");
    if (key === this.lastPrepFilterKey) return;
    this.lastPrepFilterKey = key;

    const peerMap = new Map(this.peers.map((p) => [p.peer_id, p]));
    void this.mesh.setSendFilter((remotePeerId) => {
      if (this.phase !== "Prep") return true;
      const remote = peerMap.get(remotePeerId);
      if (!remote || remote.room_role === "audience") return false;
      const remoteTeam = this.teamOfUid(remote.uid);
      const remoteTeamKey = this.teamKeyOfUid(remote.uid);
      const remoteIsController =
        remote.uid === this.judgeUid ||
        ["admin", "super"].includes(remote.club_role);
      if (this.canControl) {
        if (remoteIsController) return true;
        if (this.judgePrepChannel === "all") return true;
        return remoteTeamKey === this.judgePrepChannel;
      }
      if (remoteIsController) return true;
      return this.myTeam !== -1 && remoteTeam === this.myTeam;
    });
  }

  setJudgePrepChannel(ch: "all" | TeamKey) {
    this.judgePrepChannel = ch;
    this.refreshPrepMeshFilter();
    this.draw();
  }

  ownerOf(index: number) {
    const turn = this.rounds[index];
    if (!turn) return "";
    if (turn.role.includes("reply")) {
      const rSlot = this.replySlotForSide(turn.side as 0 | 1);
      return (
        this.roster[String(rSlot)]?.name ||
        this.c.names?.[rSlot] ||
        this.c.names?.[turn.side] ||
        this.c.names?.[turn.side + 2] ||
        ""
      );
    }
    return this.roster[String(index)]?.name || this.c.names?.[index] || "";
  }

  slotOwner(index: number) {
    return this.roster[String(index)];
  }

  canClaimSlot(index: number) {
    const t = this.rounds[index];
    if (
      !t ||
      !["Lobby", "Prep", "Ready"].includes(this.phase) ||
      !this.myUid
    ) {
      return false;
    }
    if (this.forcedSpectator && !this.canControl) return false;
    const occ = this.roster[String(index)];
    if (this.canControl) return true;
    if (this.isJudge) return false;
    if (occ) return occ.uid === this.myUid;
    if (this.myTeam !== -1 && slotTeamIndex(this.c.f, index) !== this.myTeam) {
      return false;
    }
    return true;
  }

  async init() {
    this.disposed = false;
    this.leftSent = false;
    this.history = JSON.parse(localStorage.getItem("rounds") || "[]");
    this.saved = JSON.parse(localStorage.getItem("saved") || "[]");
    this.name = localStorage.getItem("alias") || "You";

    const qs = new URLSearchParams(location.search);
    const idParam = qs.get("room") || qs.get("watch") || qs.get("member") || "";
    const isUuid = (v: string) =>
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
    if (isUuid(idParam)) {
      this.roomId = idParam;
      sessionStorage.setItem("roomId", idParam);
    } else {
      const saved = sessionStorage.getItem("roomId") || "";
      if (isUuid(saved)) this.roomId = saved;
    }
    this.watchRequested =
      qs.get("watch") === "1" || isUuid(qs.get("watch") || "");

    if (!this.peerId) {
      this.peerId =
        "p_" +
        Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) =>
          n.toString(16).padStart(2, "0"),
        ).join("");
    }

    try {
      const cfg = await api("");
      this.serverAI = this.cloud = cfg.ai;
      this.ice = cfg.ice;
      this.mesh.setIce(cfg.ice);
    } catch (e) {
      this.tell(errorText(e));
    }

    if (location.pathname === "/room" && this.roomId && !this.disposed) {
      this.pulseLoopActive = true;
      await this.pulse();
      this.scheduleNextPulse();
    }
    this.draw();
  }

  private scheduleNextPulse() {
    clearTimeout(this.pulseTimer);
    if (!this.pulseLoopActive || this.disposed || this.roomClosed || this.kicked) return;
    const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
    const meshStats = this.mesh.getConnectionStats(
      this.peerId,
      this.peers,
      this.myRoomRole,
    );
    const handshaking = meshStats.total > 0 && meshStats.connected < meshStats.total;
    let baseDelay = hidden
      ? 4500
      : handshaking
        ? 650
        : this.isAudience
          ? 3200
          : 1800;
    if (this.pulseFailures > 0) {
      baseDelay = Math.min(10000, baseDelay * Math.pow(1.7, Math.min(this.pulseFailures, 3)));
    }
    const jitter = Math.floor(Math.random() * 250);
    this.pulseTimer = window.setTimeout(async () => {
      if (this.disposed || !this.pulseLoopActive) return;
      await this.pulse();
      this.scheduleNextPulse();
    }, baseDelay + jitter);
  }

  get meshStats() {
    return this.mesh.getConnectionStats(this.peerId, this.peers, this.myRoomRole);
  }

  reconnectAudio() {
    this.mesh.reconnectAll(this.peers, this.peerId, this.myRoomRole);
    this.tell("Reconnecting chamber audio & video…");
    void this.pulse();
  }

  tell(message: string) {
    this.notice = message;
    this.draw();
    clearTimeout(this.messageTimer);
    this.messageTimer = window.setTimeout(() => {
      this.notice = "";
      this.draw();
    }, 6500);
  }

  bookmark(m: number) {
    this.saved = this.saved.includes(m)
      ? this.saved.filter((i) => i !== m)
      : this.saved.concat(m);
    localStorage.setItem("saved", JSON.stringify(this.saved));
    this.draw();
  }

  gate() {
    this.local
      ?.getAudioTracks()
      .forEach((t) => (t.enabled = this.mic && this.canUnmute));
    this.local
      ?.getVideoTracks()
      .forEach((t) => (t.enabled = this.cam && this.canSendMedia && this.canShowCam));
  }

  async media(kind: "mic" | "cam", toggle = true) {
    if (!this.canSendMedia) {
      throw Error("Audience spectators cannot broadcast camera or microphone.");
    }
    if (kind === "mic" && !this.canUnmute && !(this.mic && toggle)) {
      throw Error("Microphones are currently locked by the Judge.");
    }
    if (kind === "cam" && !this.canShowCam && !(this.cam && toggle)) {
      throw Error("Only the active floor speaker (or Judge) can show camera right now.");
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw Error("Camera and microphone require HTTPS or localhost.");
    }
    if (!this.local) this.local = new MediaStream();
    const audio = kind === "mic";
    if (this[kind] && toggle) {
      this[kind] = false;
      if (!audio) {
        this.local.getVideoTracks().forEach((t) => {
          t.stop();
          this.local!.removeTrack(t);
        });
      }
    } else {
      const existingLive = (
        audio ? this.local.getAudioTracks() : this.local.getVideoTracks()
      ).some((t) => t.readyState === "live");
      if (!existingLive) {
        const stream = await navigator.mediaDevices.getUserMedia(
          audio
            ? {
                audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                },
              }
            : { video: { width: { ideal: 640 }, height: { ideal: 480 } } },
        );
        stream.getTracks().forEach((t) => {
          this.local!.addTrack(t);
        });
      }
      this[kind] = true;
    }
    this.gate();
    await this.mesh.setLocalStream(this.local);
    this.syncVoiceMonitor();
    this.vad.resume();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("iubdc:unlock-audio"));
      window.setTimeout(
        () => window.dispatchEvent(new Event("iubdc:unlock-audio")),
        320,
      );
    }
    this.draw();
    void this.pulse();
  }

  stopMedia() {
    this.local?.getTracks().forEach((t) => t.stop());
    this.local = undefined;
    this.mic = false;
    this.cam = false;
    void this.mesh.setLocalStream(undefined);
    this.syncVoiceMonitor();
    this.draw();
  }

  async pulse() {
    if (!this.roomId || !this.peerId || this.disposed || this.pulseInFlight) {
      return;
    }
    this.pulseInFlight = true;
    let outgoing: ReturnType<RoomMesh["drainSignals"]> = [];
    try {
      outgoing = this.mesh.drainSignals();
      const t0 = Date.now();
      const res = await api("roomPulse", {
        id: this.roomId,
        peerId: this.peerId,
        mic: this.mic && this.canUnmute,
        cam: this.cam && this.canSendMedia && this.canShowCam,
        watch: this.watchRequested,
        signals: outgoing,
      });
      outgoing = [];
      const t1 = Date.now();
      if (this.disposed) return;

      if (res.closed) {
        this.roomClosed = true;
        this.pulseLoopActive = false;
        this.stopMedia();
        this.mesh.closeAll();
        clearTimeout(this.pulseTimer);
        this.tell("This debate room was closed.");
        this.draw();
        return;
      }

      if (res.kicked) {
        this.kicked = true;
        this.pulseLoopActive = false;
        this.stopMedia();
        this.mesh.closeAll();
        clearTimeout(this.pulseTimer);
        this.tell("You were removed from this debate room by the Judge.");
        this.draw();
        setTimeout(() => {
          if (!this.disposed) location.assign("/sessions");
        }, 1600);
        return;
      }

      const r = res.room;
      if (r) {
        const prevCanShowCam = this.canShowCam;
        this.roomLoaded = true;
        this.ownerUid = r.owner || "";
        this.hostName = r.host_name || "";
        this.judgeUid = r.judge_uid || null;
        this.judgeName = r.judge_name || "";
        this.roster = r.roster || {};
        this.spectatorUids = r.spectator_uids || [];
        this.myRoomRole = res.myRole || "lobby";
        this.myLockedSide =
          typeof res.myLockedSide === "number" ? res.myLockedSide : -1;
        this.myLockedTeam =
          typeof res.myLockedTeam === "number" ? res.myLockedTeam : -1;
        this.forcedSpectator = !!res.forcedSpectator;
        this.canControl = !!res.canControl;
        this.canClose = !!res.canClose;
        this.canShowCam = res.canShowCam !== false;
        this.muteLocked = !!r.mute_locked;
        if (res.avatars) this.avatars = res.avatars;
        if (typeof res.myPrepNote === "string") this.myPrepNote = res.myPrepNote;
        this.allPrepNotes =
          res.allPrepNotes && typeof res.allPrepNotes === "object"
            ? res.allPrepNotes
            : {};

        // Enforce camera-on-turn: pause local camera when it is no longer your turn
        if (prevCanShowCam && !this.canShowCam && this.cam) {
          this.cam = false;
          this.local?.getVideoTracks().forEach((t) => {
            t.stop();
            this.local!.removeTrack(t);
          });
          void this.mesh.setLocalStream(this.local);
        }

        const serverMuteSeq = Number(r.mute_seq || 0);
        const serverPersonalSeq = Number(r.my_mute_seq || 0);
        if (this.lastMuteSeq !== -1 && serverMuteSeq > this.lastMuteSeq) {
          if (!this.canControl) {
            if (this.mic) {
              this.mic = false;
              this.gate();
            }
            this.tell("The Judge muted all microphones.");
          }
        }
        if (
          this.lastPersonalMuteSeq !== -1 &&
          serverPersonalSeq > this.lastPersonalMuteSeq
        ) {
          if (this.mic) {
            this.mic = false;
            this.gate();
          }
          this.tell("The Judge muted your microphone.");
        }
        this.lastMuteSeq = serverMuteSeq;
        this.lastPersonalMuteSeq = serverPersonalSeq;

        if (this.isAudience && (this.mic || this.cam || this.local)) {
          this.stopMedia();
          if (this.forcedSpectator) {
            this.tell("The Judge moved you to audience spectate mode.");
          }
        }

        const st = r.live_state || {};
        const rtt = Math.max(0, t1 - t0);
        const sampleOffset = t1 - ((res.serverNow || t1) + Math.round(rtt / 2));
        if (!this.hasServerOffset || Math.abs(sampleOffset - this.serverOffset) > 800) {
          this.serverOffset = sampleOffset;
          this.hasServerOffset = true;
        } else {
          this.serverOffset = Math.round(this.serverOffset * 0.75 + sampleOffset * 0.25);
        }
        const offset = this.serverOffset;
        if (st.c) {
          this.c = {
            ...defaults,
            ...st.c,
            opponent: "Live opponent",
            judge: "Human judge",
          };
        }
        this.phase = (st.phase as Phase) || "Lobby";
        this.i = Number.isInteger(st.i) ? st.i : 0;
        this.end = st.end ? st.end + offset : 0;
        this.rawStarted = Number(st.started || 0);
        this.started = st.started ? st.started + offset : 0;
        this.until = st.until ? st.until + offset : 0;
        this.prepPausedRemaining = Number(st.prepPausedRemaining || 0);
        this.log = Array.isArray(st.log) ? st.log : [];
        this.verdict = st.verdict || "";
        this.ballot = st.ballot;
        this.poi = st.poi || "";
        const nextOffers: PoiOffer[] = Array.isArray(st.poiOffers)
          ? st.poiOffers
          : [];
        const nextActivePoi: ActivePoi | null =
          st.activePoi && typeof st.activePoi === "object"
            ? {
                ...st.activePoi,
                until: st.activePoi.until ? st.activePoi.until + offset : 0,
              }
            : null;
        const offerKey = nextOffers.map((o) => `${o.uid}:${o.at}`).join(",");
        if (
          this.lastPoiOfferKey !== "" &&
          nextOffers.length > this.poiOffers.length &&
          offerKey !== this.lastPoiOfferKey
        ) {
          playPoiOffer();
        }
        this.lastPoiOfferKey = offerKey || "none";
        const activeKey = nextActivePoi
          ? `${nextActivePoi.uid}:${nextActivePoi.startedAt}`
          : "none";
        if (
          this.lastActivePoiKey !== "" &&
          nextActivePoi &&
          activeKey !== this.lastActivePoiKey
        ) {
          playPoiAccept();
        }
        this.lastActivePoiKey = activeKey;
        this.poiOffers = nextOffers;
        this.activePoi = nextActivePoi;
        this.poiStats =
          st.poiStats && typeof st.poiStats === "object"
            ? {
                offered: Number(st.poiStats.offered || 0),
                accepted: Number(st.poiStats.accepted || 0),
                declined: Number(st.poiStats.declined || 0),
              }
            : { offered: 0, accepted: 0, declined: 0 };
        this.points = Array.isArray(st.points) ? st.points : [0, 0];
        this.teamPoints = Array.isArray(st.teamPoints)
          ? st.teamPoints
          : this.c.f === 2
            ? [0, 0, 0, 0]
            : [0, 0];
        this.replySpeakers = {
          gov: st.replySpeakers?.gov === 2 ? 2 : 0,
          opp: st.replySpeakers?.opp === 3 ? 3 : 1,
        };
        this.veto = st.veto && typeof st.veto === "object" ? st.veto : undefined;
        this.reaction = st.reaction || "";
        this.highlights = Array.isArray(st.highlights) ? st.highlights : [];
        this.id = r.round_id || st.id || "";
        this.prep = !!st.prep;

        this.gate();
      }

      if (Array.isArray(res.peers)) {
        this.peers = res.peers;
        this.refreshPrepMeshFilter();
        this.mesh.syncPeers(this.peers, this.peerId, this.myRoomRole);
        this.syncVoiceMonitor();
      }
      if (Array.isArray(res.signals) && res.signals.length) {
        // Run async signal handling without starving outgoing flush tracking
        await this.mesh.handleSignals(res.signals, this.myRoomRole);
        this.syncVoiceMonitor();
      }
      this.pulseFailures = 0;
      this.draw();
    } catch {
      // Re-queue unsent WebRTC offers/answers/ICE so transient network blips never strand a peer!
      if (outgoing.length) this.mesh.requeueSignals(outgoing);
      // transient network blip or high-load spike; back off smoothly
      this.pulseFailures = Math.min(this.pulseFailures + 1, 5);
    } finally {
      this.pulseInFlight = false;
      if (
        !this.disposed &&
        !this.roomClosed &&
        !this.kicked &&
        (this.needSignalFlush || this.mesh.hasPendingSignals())
      ) {
        this.needSignalFlush = false;
        clearTimeout(this.signalFlushTimer);
        this.signalFlushTimer = window.setTimeout(() => void this.pulse(), 110);
      }
    }
  }

  tick() {
    if (this.active && this.started > 0) {
      const turn = this.current;
      const elapsed = this.elapsed;
      const rem = this.remaining;
      const ot = this.overtime;
      const prefix = `${this.i}:${this.rawStarted || 0}`;
      const fire = (mark: string, strikes: 1 | 2 | 3) => {
        const k = `${prefix}:${mark}`;
        if (!this.bellMarks.has(k)) {
          this.bellMarks.add(k);
          playTimeBell(strikes);
        }
      };
      if (turn?.poi && turn.duration >= 180) {
        if (elapsed >= 60 && elapsed <= 64) fire("poiOpen", 1);
        if (rem <= 60 && rem >= 56 && elapsed >= 65) {
          fire("poiClose", 1);
        }
      }
      if (rem === 0 && ot >= 0 && ot <= 3) fire("timeUp", 2);
      if (ot >= 15 && ot <= 18) fire("graceEnd", 3);
    }
    if (this.active || this.phase === "Prep") {
      this.draw();
    }
  }

  async claimSeat(slot: number, label?: string) {
    const res = await api("roomSlot", {
      id: this.roomId,
      slot,
      action: "claim",
      name: (label ?? this.name).trim(),
    });
    if (res.roster) this.roster = res.roster;
    if (res.names) this.c = { ...this.c, names: res.names };
    await this.pulse();
  }

  async moveSeat(slot: number, label?: string) {
    const res = await api("roomSlot", {
      id: this.roomId,
      slot,
      action: "move",
      name: (label ?? this.name).trim(),
    });
    if (res.roster) this.roster = res.roster;
    if (res.names) this.c = { ...this.c, names: res.names };
    await this.pulse();
  }

  async leaveSeat(slot: number) {
    const res = await api("roomSlot", {
      id: this.roomId,
      slot,
      action: "leave",
    });
    if (res.roster) this.roster = res.roster;
    if (res.names) this.c = { ...this.c, names: res.names };
    await this.pulse();
  }

  async assign(slot: number, name: string) {
    const clean = name.trim();
    if (!clean) await this.leaveSeat(slot);
    else await this.claimSeat(slot, clean);
  }

  async control(cmd: string, extra: Record<string, unknown> = {}) {
    await api("roomControl", { id: this.roomId, cmd, ...extra });
    await this.pulse();
  }

  async startDebate(usePrep = false, openFloorFirst = false) {
    await this.control("startDebate", { prep: usePrep, openFloorFirst });
  }

  async beginSpeech() {
    await this.control("beginSpeech");
  }

  async skipSpeech() {
    await this.control("skipSpeech");
  }

  async extendTime(seconds: number) {
    await this.control("extendTime", { seconds });
    this.tell(`Extended timer by +${seconds >= 60 ? seconds / 60 + " min" : seconds + "s"}.`);
  }

  async togglePrepPause() {
    await this.control("togglePrepPause");
  }

  async endPrep() {
    await this.control("endPrep");
    this.tell("Prep time ended — chamber called to order.");
  }

  async savePrepNote(note: string) {
    this.myPrepNote = note;
    await api("roomControl", { id: this.roomId, cmd: "savePrepNote", note });
  }

  async endSpeech() {
    await this.control("endSpeech");
  }

  async finishEarly() {
    await this.control("finishEarly");
  }

  async decide(ballot: Ballot) {
    const b = calculate(this.c.f, ballot);
    await this.control("submitBallot", { ballot: b });
  }

  async forceMuteAll() {
    await this.control("forceMuteAll");
    this.tell("Muted all debater microphones.");
  }

  async toggleMuteLock() {
    await this.control("toggleMuteLock");
  }

  async mutePeer(targetUid: string) {
    await this.control("mutePeer", { targetUid });
  }

  async swapSlots(slotA: number, slotB: number) {
    await this.control("swapSlots", { slotA, slotB });
    this.tell("Speaker positions swapped.");
  }

  async swapBenches() {
    await this.control("swapBenches");
    this.tell("Swapped Government and Opposition benches.");
  }

  async assignSlotToMember(slot: number, targetUid: string) {
    await this.control("assignSlot", { slot, targetUid });
  }

  async moveToSpectate(targetUid: string) {
    await this.control("moveToSpectate", { targetUid });
    this.tell("Moved participant to audience spectate mode.");
  }

  async allowSpeak(targetUid: string) {
    await this.control("allowSpeak", { targetUid });
    this.tell("Participant can now take a speaker seat again.");
  }

  async kickParticipant(targetUid: string) {
    await this.control("kick", { targetUid });
    this.tell("Removed participant from the debate room.");
  }

  async claimJudge() {
    await this.control("claimJudge");
    this.tell("You are now the Judge with full room controls.");
  }

  async leaveJudge() {
    await this.control("leaveJudge");
    this.tell("You stepped down from the Judge seat.");
  }

  async judgeMark(mark: string) {
    await this.control("judgeMark", { mark });
  }

  async point(
    poiAction:
      | "offer"
      | "withdraw"
      | "accept"
      | "decline"
      | "declineAll"
      | "endPoi",
    targetUid?: string,
  ) {
    await this.control("poi", {
      poiAction,
      ...(targetUid ? { targetUid } : {}),
    });
  }

  async setReplySpeaker(side: 0 | 1, slot: number) {
    await this.control("setReplySpeaker", { side, slot });
  }

  async vetoMotion(index: number, side?: 0 | 1) {
    await this.control("vetoMotion", {
      index,
      ...(side !== undefined ? { side } : {}),
    });
  }

  async closeRoom() {
    await api("roomClose", { id: this.roomId });
    sessionStorage.removeItem("roomId");
    this.leftSent = true;
    this.stopMedia();
    this.mesh.closeAll();
    location.assign("/sessions");
  }

  notifyLeavePeer() {
    if (this.leftSent || !this.peerId || !this.roomId || this.roomClosed || this.kicked)
      return;
    this.leftSent = true;
    void fetch("/api?task=roomLeavePeer", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-floorline": "room" },
      body: JSON.stringify({ id: this.roomId, peerId: this.peerId }),
      keepalive: true,
    }).catch(() => {});
  }

  async leaveRoomCleanly() {
    this.disposed = true;
    this.pulseLoopActive = false;
    clearTimeout(this.pulseTimer);
    clearTimeout(this.signalFlushTimer);
    clearTimeout(this.messageTimer);
    if (!this.leftSent && this.peerId && this.roomId && !this.roomClosed && !this.kicked) {
      this.leftSent = true;
      await fetch("/api?task=roomLeavePeer", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-floorline": "room" },
        body: JSON.stringify({ id: this.roomId, peerId: this.peerId }),
        keepalive: true,
      }).catch(() => {});
    }
    if (this.recording) {
      await this.stopLocalRecording().catch(() => {});
    }
    this.vad.dispose();
    this.local?.getTracks().forEach((t) => t.stop());
    this.mesh.closeAll();
    void this.recCtx?.close().catch(() => {});
    silence();
  }

  get allSlots() {
    return speakerSlots(this.c.f);
  }

  async remove(r: Round) {
    localStorage.removeItem("floorline:review:" + r.id);
    for (const s of r.log) if (s.clip) await storage(s.clip, null);
    this.history = this.history.filter((h) => h.id !== r.id);
    localStorage.setItem("rounds", JSON.stringify(this.history));
    this.draw();
  }

  dispose() {
    this.disposed = true;
    this.pulseLoopActive = false;
    clearTimeout(this.pulseTimer);
    clearTimeout(this.signalFlushTimer);
    clearTimeout(this.messageTimer);
    this.notifyLeavePeer();
    const finishTeardown = () => {
      this.vad.dispose();
      this.local?.getTracks().forEach((t) => t.stop());
      this.mesh.closeAll();
      void this.recCtx?.close().catch(() => {});
      silence();
    };
    if (this.recording) {
      void this.stopLocalRecording()
        .catch(() => {})
        .finally(finishTeardown);
    } else {
      finishTeardown();
    }
  }
}
