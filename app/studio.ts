import { request, snapshot } from "./sessionClient";
import { calculate, judged, type Ballot } from "./score";
import {
  chosen,
  defaults,
  motions,
  order,
  formats,
  sides,
  type Settings,
  type Speech,
  type Round,
} from "./debate";
import { api, Link, say, storage, type Seat } from "./media";
type Phase =
  | "Lobby"
  | "Ready"
  | "Speaking"
  | "Preparing"
  | "Review"
  | "Complete"
  | "Prep";
const error = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Try again.";
import { connectDevice, deviceAI, silence, unlockVoice } from "./media";
export class Studio {
  ballot?: Ballot;
  consent = false;
  uploads = new Map<string, Blob>();
  archiveStatus = "";
  private syncing = Promise.resolve();
  capture(retry = false) {
    if (!this.host || (!retry && this.i > 1)) return;
    const i = this.i;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        snapshot()
          .then((blob) => {
            this.uploads.set("image&turn=" + i, blob);
            this.pushMedia();
          })
          .catch(() => {
            this.tell(
              "Screenshot could not be taken. Retry from round review.",
            );
          });
      }),
    );
  }
  async pushMedia() {
    for (const [key, blob] of this.uploads) {
      try {
        await request("upload&id=" + this.id + "&kind=" + key, blob);
        this.uploads.delete(key);
      } catch {
        this.archiveStatus = "Media upload failed. Retry before leaving.";
        this.draw();
      }
    }
  }
  publish() {
    if (!this.host || !this.id) return;
    const payload = {
      action: "sync",
      id: this.id,
      log: this.log.map(({ clip, ...entry }) => entry),
      verdict: this.verdict,
      closed: this.phase === "Complete",
      ballot: this.ballot,
    };
    this.archiveStatus = "Saving to sessions…";
    this.syncing = this.syncing
      .then(async () => {
        await request("sync", payload);
        await this.pushMedia();
        if (!this.uploads.size) this.archiveStatus = "Saved to public sessions";
      })
      .catch((e) => {
        this.archiveStatus = "Save failed. " + error(e);
      })
      .finally(() => this.draw());
  }
  decide(ballot: Ballot) {
    const b = calculate(this.c.f, ballot);
    if (this.phase !== "Review") return;
    if (!this.host) {
      this.guestLink?.send({ ballot: b });
      return;
    }
    this.ballot = b;
    this.verdict = b.winner + " wins. " + b.reason;
    this.complete();
  }
  failedAudio?: Blob;
  progress = "";
  timerOnly = false;
  localVoice = false;
  serverAI = false;
  disposed = false;
  async connect(manual = true) {
    this.localVoice = await connectDevice(manual);
    this.cloud = this.localVoice || this.serverAI;
    if (manual)
      this.tell(
        this.localVoice
          ? "Free AI ready. Voice processing stays on this computer."
          : "Start IUBDC Voice on this computer and allow local network access, then try again.",
      );
    this.draw();
  }
  ownerOf(index: number) {
    const turn = this.rounds[index];
    if (!turn) return "";
    if (turn.role.includes("reply"))
      return (
        this.c.names?.[index] ||
        this.c.names?.[turn.side] ||
        this.c.names?.[turn.side + 2] ||
        ""
      );
    return this.c.names?.[index] || "";
  }
  isVirtual(index: number) {
    const t = this.rounds[index];
    return !!(
      this.bot &&
      t &&
      (t.side !== this.c.side || (this.c.autoTeam && !this.ownerOf(index)))
    );
  }
  slotOwner(index: number) {
    return this.roster[String(index)];
  }
  canClaimSlot(index: number) {
    const t = this.rounds[index];
    if (!t || this.phase !== "Lobby" || this.mine < 0) return false;
    if (!this.solo && t.side !== this.mine) return false;
    const occ = this.roster[String(index)];
    if (occ && this.myUid && occ.uid !== this.myUid) return false;
    return true;
  }
  async assign(index: number, name: string) {
    const t = this.rounds[index];
    if (
      !t ||
      this.phase !== "Lobby" ||
      this.mine < 0 ||
      (!this.solo && t.side !== this.mine)
    )
      return;
    const occ = this.roster[String(index)];
    if (occ && this.myUid && occ.uid !== this.myUid) {
      this.tell("That speaker spot is already taken by another debater.");
      return;
    }
    const clean = name.trim().slice(0, 32);
    const activeRoomId = this.roomId || this.watchId;
    if (activeRoomId) {
      try {
        const res = await api("roomSlot", {
          id: activeRoomId,
          slot: index,
          name: clean,
        });
        if (res.roster) this.roster = res.roster;
        if (res.names) this.c = { ...this.c, names: res.names };
      } catch (e) {
        this.tell(error(e));
        return;
      }
    } else if (!this.host) {
      this.guestLink?.send({ seat: index, label: clean, uid: this.myUid });
      return;
    } else {
      const nextRoster = { ...this.roster };
      const nextNames = { ...this.c.names };
      if (!clean) {
        delete nextRoster[String(index)];
        delete nextNames[index];
      } else {
        if (this.myUid) nextRoster[String(index)] = { uid: this.myUid, name: clean };
        nextNames[index] = clean;
      }
      this.roster = nextRoster;
      this.c = { ...this.c, names: nextNames };
    }
    if (!this.host && this.guestLink) {
      this.guestLink.send({ seat: index, label: clean, uid: this.myUid });
    }
    this.sync();
  }
  changeJudge(judge: string) {
    if (
      this.phase !== "Lobby" ||
      !this.host ||
      this.c.fixture ||
      this.judgeOnline
    )
      return;
    this.links.judge?.close();
    delete this.links.judge;
    delete this.urls.judge;
    this.update({ judge });
  }
  switchTo(mode: string) {
    if (
      this.phase !== "Lobby" ||
      !this.host ||
      this.c.fixture ||
      this.opponentOnline
    )
      return;
    this.links.opponent?.close();
    delete this.links.opponent;
    delete this.urls.opponent;
    const names = { ...this.c.names };
    if (mode !== "Pass the mic")
      for (const key of Object.keys(names))
        if (this.rounds[+key]?.side !== this.mine) delete names[key];
    this.update({
      opponent: mode,
      names,
      autoTeam: mode === "AI opponent" && this.c.f !== 0,
    });
  }
  setProgress(v: string) {
    this.progress = v;
    this.draw();
  }

  c = { ...defaults };
  phase: Phase = "Lobby";
  i = 0;
  end = 0;
  started = 0;
  log: Speech[] = [];
  verdict = "";
  poi = "";
  until = 0;
  reaction = "";
  points = [0, 0];
  highlights: NonNullable<Speech["highlights"]> = [];
  spoken = "";
  id = "";
  history: Round[] = [];
  saved: number[] = [];
  name = "You";
  myUid = "";
  notice = "";
  cloud = false;
  ice: RTCIceServer[] = [];
  seat: Seat | "host" | "audience" | "member" = "host";
  enrolledSide = -1;
  enrolledSlot = -1;
  roster: Record<string, { uid: string; name: string }> = {};
  local?: MediaStream;
  links: Partial<Record<Seat, Link>> = {};
  urls: Partial<Record<Seat, string>> = {};
  spectatorLinks = new Map<string, Link>();
  watchLink?: Link;
  watchId = "";
  roomId = "";
  roomPublished = false;
  private roomSyncTimer?: number;
  private roomHeartbeat?: number;
  private watchTimer?: number;
  peer = { mic: false, cam: false, name: "Guest" };
  owner = { mic: false, cam: false, name: "Host" };
  chair = { mic: false, cam: false, name: "Judge" };
  mic = false;
  cam = false;
  judgeOnline = false;
  opponentOnline = false;
  joined = false;
  invitation = "";
  recorder?: MediaRecorder;
  ctx?: AudioContext;
  clips: Blob[] = [];
  audioNodes: AudioNode[] = [];
  timer?: number;
  wake?: number;
  messageTimer?: number;
  constructor(public draw: () => void) {}
  get host() {
    return this.seat === "host";
  }
  get audience() {
    return this.seat === "audience";
  }
  get memberSeat() {
    return this.seat === "member";
  }
  get rounds() {
    return order(this.c.f, this.c.seconds);
  }
  get current() {
    return this.rounds[this.i];
  }
  get mine() {
    return this.host
      ? this.c.side
      : this.seat === "member"
        ? this.enrolledSide
        : this.seat === "judge" || this.seat === "audience"
          ? -1
          : 1 - this.c.side;
  }
  get active() {
    return this.phase === "Speaking";
  }
  get bot() {
    return (
      this.c.opponent === "Practice partner" ||
      this.c.opponent === "AI opponent"
    );
  }
  get solo() {
    return this.c.opponent === "Pass the mic";
  }
  get robotTurn() {
    return this.isVirtual(this.i);
  }
  get remaining() {
    return Math.max(0, Math.ceil((this.end - Date.now()) / 1000));
  }
  get canTalk() {
    return (
      this.active &&
      !this.robotTurn &&
      (this.solo ||
        this.current.side === this.mine ||
        (this.poi === "accepted" && this.until > Date.now())) &&
      this.mine !== -1
    );
  }
  get window() {
    return (
      this.active &&
      this.current.poi &&
      this.remaining > 60 &&
      this.remaining <= 360
    );
  }
  get useAI() {
    return (
      this.c.cloud ||
      this.c.judge === "AI judge" ||
      this.c.opponent === "AI opponent"
    );
  }
  get guestLink() {
    return this.seat === "host" ||
      this.seat === "audience" ||
      this.seat === "member"
      ? undefined
      : this.links[this.seat];
  }
  get user() {
    return { mic: this.mic, cam: this.cam, name: this.name };
  }
  async init() {
    this.disposed = false;
    this.history = JSON.parse(localStorage.getItem("rounds") || "[]");
    this.saved = JSON.parse(localStorage.getItem("saved") || "[]");
    this.name = localStorage.getItem("alias") || "You";
    const qs = new URLSearchParams(location.search);
    const watch = qs.get("watch") || "";
    const member = qs.get("member") || "";
    const slotParam = qs.get("slot");
    const sideParam = qs.get("side");
    if (slotParam !== null && /^\d+$/.test(slotParam))
      this.enrolledSlot = Number(slotParam);
    if (sideParam !== null && /^[01]$/.test(sideParam))
      this.enrolledSide = Number(sideParam);
    const isUuid = (v: string) =>
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
    if (isUuid(watch)) {
      this.seat = "audience";
      this.watchId = watch;
      this.joined = true;
    } else if (isUuid(member)) {
      this.seat = "member";
      this.watchId = member;
      this.roomId = member;
      this.joined = true;
    } else {
      const match = location.hash.match(/^#(opponent|judge)-([a-f0-9]{48})$/);
      if (match) {
        this.seat = match[1] as Seat;
        this.invitation = match[2];
      }
    }
    this.draw();
    try {
      const cfg = await api("");
      this.serverAI = this.cloud = cfg.ai;
      this.ice = cfg.ice;
    } catch (e) {
      this.tell(error(e));
    }
    if (["/setup", "/room", "/history"].includes(location.pathname))
      await this.connect(false);
    if ((this.audience || this.memberSeat) && !this.disposed)
      void this.startWatch();
    this.draw();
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
  update(delta: Partial<Settings>) {
    if (!this.host || this.phase !== "Lobby") return;
    this.c = { ...this.c, ...delta };
    this.sync();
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
      .forEach((t) => (t.enabled = this.mic && this.canTalk));
    this.local?.getVideoTracks().forEach((t) => (t.enabled = this.cam));
  }
  private snapshotState() {
    const {
      phase,
      i,
      end,
      c,
      verdict,
      ballot,
      id,
      log,
      poi,
      until,
      points,
      reaction,
      spoken,
      owner,
      peer,
      chair,
      judgeOnline,
      opponentOnline,
      roster,
    } = this;
    return {
      phase,
      i,
      end,
      c,
      verdict,
      ballot,
      id,
      log,
      poi,
      until,
      points,
      reaction,
      spoken,
      owner,
      peer,
      chair,
      judgeOnline,
      opponentOnline,
      roster,
      now: Date.now(),
    };
  }
  private applyState(s: any) {
    if (!s || !s.c) return;
    const offset = Date.now() - (s.now || Date.now());
    if (s.spoken && s.spoken !== this.spoken) say(s.spoken).catch(() => {});
    if (!s.spoken && this.spoken) silence();
    for (const key of [
      "phase",
      "i",
      "c",
      "verdict",
      "ballot",
      "id",
      "log",
      "poi",
      "points",
      "reaction",
      "spoken",
      "owner",
      "peer",
      "chair",
      "judgeOnline",
      "opponentOnline",
      "roster",
    ] as const)
      (this as any)[key] = s[key];
    if (!this.roster) this.roster = {};
    if (!this.chair) this.chair = { mic: false, cam: false, name: "Judge" };
    this.end = (s.end || 0) + offset;
    this.until = (s.until || 0) + offset;
    if (this.phase === "Complete" && this.local?.getTracks().length)
      this.stopMedia();
    this.gate();
    this.draw();
  }
  async ensureRoom() {
    if (!this.host || this.disposed || location.pathname !== "/room") return;
    if (!this.roomId) {
      const saved = sessionStorage.getItem("roomId");
      this.roomId =
        saved &&
        /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(saved)
          ? saved
          : crypto.randomUUID();
      sessionStorage.setItem("roomId", this.roomId);
    }
    if (
      this.phase === "Lobby" &&
      this.c.opponent === "Live opponent" &&
      !this.urls.opponent &&
      !this.opponentOnline
    ) {
      await this.invite("opponent").catch(() => {});
    }
    if (
      this.phase === "Lobby" &&
      this.c.judge !== "AI judge" &&
      !this.urls.judge &&
      !this.judgeOnline
    ) {
      await this.invite("judge", true).catch(() => {});
    }
    await this.pushRoom(true);
    clearInterval(this.roomHeartbeat);
    this.roomHeartbeat = window.setInterval(() => {
      if (!this.disposed && this.host) void this.pushRoom(false);
    }, 3500);
  }
  async pushRoom(immediate = false) {
    if (!this.host || !this.roomId || this.disposed) return;
    if (!immediate) {
      clearTimeout(this.roomSyncTimer);
    }
    const oppLabel = this.opponentOnline
      ? this.peer.name
      : this.solo
        ? "Shared mic"
        : this.bot
          ? this.c.opponent === "AI opponent"
            ? "AI speaker"
            : "Practice partner"
          : "";
    const govName = this.c.side === 0 ? this.name : oppLabel;
    const oppName = this.c.side === 1 ? this.name : oppLabel;
    const judgeName = this.judgeOnline
      ? this.chair.name &&
        this.chair.name !== "You" &&
        this.chair.name !== "Judge"
        ? this.chair.name
        : "Judge seated"
      : this.c.judge === "Human judge"
        ? ""
        : this.c.judge;
    const oppHash = this.urls.opponent
      ? new URL(this.urls.opponent).hash
      : null;
    const judgeHash = this.urls.judge ? new URL(this.urls.judge).hash : null;
    const stage =
      this.phase === "Lobby"
        ? "Lobby"
        : this.phase === "Complete"
          ? "Complete"
          : "Live";
    try {
      const res = await api(this.roomPublished ? "roomSync" : "roomOpen", {
        id: this.roomId,
        motion: chosen(this.c).title,
        format: this.c.f,
        host_side: this.c.side,
        opponent_mode: this.c.opponent,
        judge_mode: this.c.judge,
        gov_name: govName,
        opp_name: oppName,
        judge_name: judgeName,
        opponent_invite: !this.opponentOnline ? oppHash : null,
        judge_invite: !this.judgeOnline ? judgeHash : null,
        stage,
        round_id: this.id || null,
        roster: this.roster,
        live_state: this.snapshotState(),
      });
      this.roomPublished = true;
      if (res.roster && typeof res.roster === "object") {
        const prev = JSON.stringify(this.roster);
        this.roster = res.roster;
        const mergedNames: Record<string, string> = { ...this.c.names };
        for (const [k, v] of Object.entries(this.roster)) {
          if (v?.name) mergedNames[k] = v.name;
        }
        this.c = { ...this.c, names: mergedNames };
        if (JSON.stringify(this.roster) !== prev) {
          const state = this.snapshotState();
          Object.values(this.links).forEach((link) => link.send({ state }));
          this.draw();
        }
      }
      for (const sp of res.spectators || []) {
        if (this.spectatorLinks.has(sp.id)) continue;
        const link = new Link("judge", true, this.ice, (kind) => {
          if (kind === "lost") {
            link.close();
            this.spectatorLinks.delete(sp.id);
          }
        });
        this.spectatorLinks.set(sp.id, link);
        link
          .answerSpectator(this.roomId, sp.id, sp.offer)
          .then(() => this.attach())
          .catch(() => {
            link.close();
            this.spectatorLinks.delete(sp.id);
          });
      }
    } catch {}
  }
  async startWatch() {
    if (!this.watchId || this.disposed) return;
    this.watchLink?.close();
    this.watchLink = new Link("judge", false, this.ice, (kind) => {
      if (kind === "track") this.draw();
    });
    void this.watchLink.joinAsSpectator(this.watchId).catch(() => {});
    const poll = async () => {
      if (this.disposed) return;
      try {
        const res = await fetch(
          "/api?task=roomWatch&id=" + encodeURIComponent(this.watchId),
          { cache: "no-store" },
        );
        if (res.ok) {
          const data = await res.json();
          if (data?.room?.id) this.roomId = data.room.id;
          if (data?.room?.roster) this.roster = data.room.roster;
          if (data?.room?.live_state?.c) {
            this.applyState(data.room.live_state);
            if (data?.room?.roster) {
              this.roster = data.room.roster;
              const mergedNames: Record<string, string> = { ...this.c.names };
              for (const [k, v] of Object.entries(this.roster)) {
                if (v?.name) mergedNames[k] = v.name;
              }
              this.c = { ...this.c, names: mergedNames };
              this.draw();
            }
          }
        } else if (res.status === 404) {
          this.tell("This debate room has closed.");
          clearInterval(this.watchTimer);
        }
      } catch {}
    };
    await poll();
    clearInterval(this.watchTimer);
    this.watchTimer = window.setInterval(poll, 2000);
  }
  sync() {
    this.gate();
    if (this.host) {
      this.owner = this.user;
      this.judgeOnline = !!this.links.judge?.ready;
      this.opponentOnline = !!this.links.opponent?.ready;
      const state = this.snapshotState();
      Object.values(this.links).forEach((link) => link.send({ state }));
      if (this.roomPublished) {
        clearTimeout(this.roomSyncTimer);
        this.roomSyncTimer = window.setTimeout(() => void this.pushRoom(true), 250);
      }
    } else if (!this.audience && !this.memberSeat) {
      this.guestLink?.send({ user: this.user });
    }
    this.draw();
  }
  attach() {
    if (!this.local) this.local = new MediaStream();
    for (const link of Object.values(this.links))
      link
        .attach(
          this.local,
          this.host && link.seat === "judge"
            ? this.links.opponent?.incoming
            : undefined,
          this.host && link.seat === "opponent"
            ? this.links.judge?.incoming
            : undefined,
        )
        .catch(() =>
          this.tell("Could not send a media track. Rejoin the room."),
        );
    for (const link of this.spectatorLinks.values())
      link
        .attach(
          this.local,
          this.links.opponent?.incoming,
          this.links.judge?.incoming,
        )
        .catch(() => {});
  }
  async media(kind: "mic" | "cam", toggle = true) {
    if (!navigator.mediaDevices?.getUserMedia)
      throw Error("Camera and microphone require HTTPS or localhost.");
    if (!this.local) this.local = new MediaStream();
    const audio = kind === "mic";
    if (this[kind] && toggle) {
      this[kind] = false;
      if (!audio)
        this.local.getVideoTracks().forEach((t) => {
          t.stop();
          this.local!.removeTrack(t);
        });
    } else {
      if (
        !(
          audio ? this.local.getAudioTracks() : this.local.getVideoTracks()
        ).some((t) => t.readyState === "live")
      ) {
        const stream = await navigator.mediaDevices.getUserMedia(
          audio
            ? { audio: { echoCancellation: true, noiseSuppression: true } }
            : { video: { width: { ideal: 960 }, height: { ideal: 640 } } },
        );
        stream.getTracks().forEach((t) => {
          t.enabled = !audio;
          this.local!.addTrack(t);
        });
      }
      this[kind] = true;
    }
    this.attach();
    this.sync();
  }
  create(seat: Seat) {
    this.links[seat]?.close();
    const link = new Link(seat, this.host, this.ice, (kind, data) => {
      if (kind === "track") {
        this.attach();
        this.draw();
      }
      if (kind === "open") {
        this.joined = true;
        this.attach();
        if (this.host)
          this.c = {
            ...this.c,
            ...(seat === "judge"
              ? { judge: "Human judge" }
              : { opponent: "Live opponent" }),
          };
        this.sync();
        this.tell("Connected to the room.");
      }
      if (kind === "lost" || kind === "expired") {
        link.close();
        delete this.urls[seat];
        delete this.links[seat];
        if (!this.host) this.joined = false;
        if (this.host && seat === "judge") {
          this.chair = { mic: false, cam: false, name: "Judge" };
          this.attach();
        }
        this.sync();
        this.tell(
          kind === "lost"
            ? "Connection lost. Use a new invitation."
            : "Link expired. Create a new invite.",
        );
        if (
          this.host &&
          this.phase === "Lobby" &&
          ((seat === "opponent" && this.c.opponent === "Live opponent") ||
            (seat === "judge" && this.c.judge === "Human judge"))
        ) {
          void this.invite(seat).catch(() => {});
        }
      }
      if (kind === "message") this.receive(seat, data);
    });
    this.links[seat] = link;
    return link;
  }
  async invite(seat: Seat, keepMode = false) {
    if (!this.host) return;
    if (
      !keepMode &&
      this.phase !== "Lobby" &&
      (seat === "opponent"
        ? this.c.opponent !== "Live opponent"
        : this.c.judge !== "Human judge")
    )
      throw Error("Invite other participants before starting the debate.");
    if (!keepMode) {
      this.update(
        seat === "opponent"
          ? { opponent: "Live opponent" }
          : { judge: "Human judge" },
      );
    }
    this.urls[seat] = await this.create(seat).invite();
    this.draw();
  }
  async join() {
    if (this.seat === "host" || this.seat === "audience" || this.seat === "member")
      return;
    unlockVoice();
    if (this.seat === "opponent") await this.media("mic", false);
    await this.create(this.seat).join(this.invitation);
    this.tell("Connecting to the host…");
  }
  receive(seat: Seat, msg: any) {
    if (!this.host && msg.state) {
      this.applyState(msg.state);
      return;
    }
    if (!this.host) return;
    if (seat === "opponent") {
      if (
        Number.isInteger(msg.seat) &&
        this.phase === "Lobby" &&
        this.rounds[msg.seat]?.side === 1 - this.mine
      ) {
        const key = String(msg.seat);
        const existing = this.roster[key];
        const senderUid = typeof msg.uid === "string" ? msg.uid : "";
        if (!existing || !senderUid || existing.uid === senderUid) {
          const label = String(msg.label || "")
            .trim()
            .slice(0, 32);
          const nextRoster = { ...this.roster };
          const nextNames = { ...this.c.names };
          if (!label) {
            delete nextRoster[key];
            delete nextNames[msg.seat];
          } else {
            if (senderUid) nextRoster[key] = { uid: senderUid, name: label };
            nextNames[msg.seat] = label;
          }
          this.roster = nextRoster;
          this.c = { ...this.c, names: nextNames };
          this.sync();
        }
      }
      if (msg.user) {
        this.peer = {
          name: String(msg.user.name).slice(0, 30),
          mic: !!msg.user.mic,
          cam: !!msg.user.cam,
        };
        this.sync();
      }
      if (msg.finish && this.active && this.current.side !== this.mine)
        this.finish();
      if (msg.poi) this.point(msg.poi, 1 - this.mine);
    }
    if (seat === "judge" && msg.user) {
      this.chair = {
        name: String(msg.user.name || "Judge").slice(0, 30),
        mic: false,
        cam: !!msg.user.cam,
      };
      this.sync();
    }
    if (seat === "judge" && this.c.judge === "Human judge") {
      if (
        ["Strong rebuttal", "Clear mechanism", "Impact weighed"].includes(
          msg.mark,
        ) &&
        this.active &&
        this.highlights.length < 40
      ) {
        this.points[this.current.side]++;
        this.reaction = msg.mark.slice(0, 70);
        this.highlights.push({
          at: Math.max(0, Math.floor((Date.now() - this.started) / 1000)),
          label: this.reaction,
        });
        this.sync();
      }
      if (msg.ballot && this.phase === "Review") {
        try {
          this.decide(msg.ballot);
        } catch {
          this.tell("Invalid ballot. Ask the judge to resubmit.");
        }
      }
    }
  }
  point(action: string, side = this.mine) {
    if (!this.host) {
      this.guestLink?.send({ poi: action });
      return;
    }
    if (!this.window) return;
    if (action === "offer" && side !== this.current.side && !this.poi)
      this.poi = "offered";
    if (side === this.current.side && this.poi === "offered") {
      this.poi = action === "accept" ? "accepted" : "";
      this.until = Date.now() + 15000;
    }
    this.sync();
  }
  async start(prep = false) {
    if (!this.host || this.phase !== "Lobby") return;
    if (this.c.opponent === "Live opponent" && !this.opponentOnline)
      throw Error("Invite your opponent and wait for them to connect.");
    if (this.c.judge === "Human judge" && !this.judgeOnline)
      throw Error("Invite your judge and wait for them to connect.");
    if (this.useAI && !this.cloud)
      throw Error(
        "Connect the free AI service before starting, or choose self-review.",
      );
    if (!this.consent)
      throw Error("Confirm that everyone agrees to public recording.");
    this.c = { ...this.c, localAI: deviceAI };
    if (this.timerOnly) this.stopMedia();
    if (!this.timerOnly) {
      if (!window.MediaRecorder)
        throw Error(
          "This browser does not support recording. Try a timer-only round.",
        );
      unlockVoice();
      this.ctx ??= new AudioContext();
      await this.ctx.resume();
      try {
        await this.media("mic", false);
      } catch {
        throw Error(
          "Microphone unavailable. Allow microphone access in this browser, then retry. You can also start a timer-only round.",
        );
      }
    }
    this.id = crypto.randomUUID();
    try {
      await request("open", {
        action: "open",
        id: this.id,
        consent: this.consent,
        motion: chosen(this.c).title,
        judge: this.c.judge,
        format: this.c.f,
        speakers: this.rounds.map((t, i) =>
          this.isVirtual(i)
            ? "AI speaker"
            : this.ownerOf(i) ||
              (t.side === this.mine
                ? this.name
                : this.solo
                  ? "Shared mic"
                  : this.peer.name),
        ),
      });
    } catch (e) {
      this.stopMedia();
      throw e;
    }
    this.ballot = undefined;
    this.i = 0;
    this.log = [];
    this.verdict = "";
    this.points = [0, 0];
    this.reaction = "";
    this.phase = prep ? "Prep" : "Ready";
    this.end = Date.now() + (this.c.f === 1 ? 1800 : 900) * 1000;
    this.sync();
    if (!prep) {
      if (this.robotTurn) void this.begin();
      else await this.begin();
    }
  }
  tick() {
    if (this.active || this.phase === "Prep") {
      if (this.host) {
        if (this.remaining === 0) {
          if (this.active) this.finish();
          else {
            this.phase = "Ready";
            this.sync();
          }
        } else if (
          this.poi &&
          ((this.poi === "offered" && !this.window) ||
            (this.poi === "accepted" && Date.now() >= this.until))
        ) {
          this.poi = "";
          this.sync();
        }
      }
      this.draw();
    }
  }
  data() {
    return {
      motion: chosen(this.c).title,
      context: chosen(this.c).info,
      format: formats[this.c.f],
      speeches: this.log.map(({ role, team, text }) => ({ role, team, text })),
    };
  }
  async begin() {
    if (!this.host || !["Ready", "Prep"].includes(this.phase)) return;
    this.poi = "";
    this.progress = "";
    this.spoken = "";
    const turn = this.current,
      m = chosen(this.c);
    if (this.robotTurn) {
      this.phase = "Preparing";
      this.progress = "Building the next speech…";
      this.sync();
      if (this.c.opponent === "AI opponent" && !this.log.some((s) => !s.text)) {
        try {
          this.spoken = (await api("speech", { ...this.data(), turn })).text;
        } catch (e) {
          this.phase = "Ready";
          this.sync();
          this.tell(
            "AI response unavailable. Retry this speech or end the round.",
          );
          return;
        }
      }
      if (!this.spoken && this.c.opponent === "AI opponent") {
        this.phase = "Ready";
        this.sync();
        this.tell(
          "AI needs the previous transcript. Repeat the missing speech.",
        );
        return;
      }
      if (!this.spoken)
        this.spoken =
          this.i < 2
            ? m.lines[turn.side]
            : "The question is which cost is harder to undo. " +
              m.lines[turn.side].split(". ")[0] +
              ". Explain why your alternative protects the people affected, even if that risk remains.";
      if (this.disposed) return;
      this.progress = "Preparing the speaker’s voice…";
      this.draw();
      const beginVoice = () => {
        if (this.disposed || this.phase !== "Preparing") return;
        this.highlights = [];
        this.started = Date.now();
        this.end = this.started + turn.duration * 1000;
        this.phase = "Speaking";
        this.capture();
        this.sync();
      };
      const idx = this.i;
      try {
        await say(this.spoken, false, beginVoice, (stream) => {
          this.clips = [];
          this.recorder = new MediaRecorder(stream, {
            audioBitsPerSecond: 48000,
          });
          this.recorder.ondataavailable = (e) => {
            if (e.data.size) this.clips.push(e.data);
          };
          this.recorder.start(1000);
        });
        if (!this.disposed && this.i === idx && this.active)
          await this.finish();
      } catch {
        if (!this.disposed && this.i === idx) {
          beginVoice();
          if (this.active)
            this.tell(
              "Voice playback unavailable. The speech is shown below the chamber.",
            );
        }
      }
      return;
    } else if (!this.timerOnly) {
      if (
        !this.solo &&
        turn.side !== this.mine &&
        (!this.peer.mic || !this.opponentOnline)
      )
        return this.tell("The opponent needs to enable their mic first.");
      if ((this.solo || turn.side === this.mine) && !this.mic)
        await this.media("mic", false);
      const ctx = this.ctx!;
      await ctx.resume();
      const mix = ctx.createMediaStreamDestination();
      this.audioNodes = [];
      for (const stream of [this.local, this.links.opponent?.incoming]) {
        if (!stream?.getAudioTracks().length) continue;
        const source = ctx.createMediaStreamSource(stream);
        source.connect(mix);
        this.audioNodes.push(source);
      }
      this.clips = [];
      this.recorder = new MediaRecorder(mix.stream, {
        audioBitsPerSecond: 64000,
      });
      this.recorder.ondataavailable = (e) => {
        if (e.data.size) this.clips.push(e.data);
      };
      this.recorder.start(1000);
    }
    this.highlights = [];
    this.started = Date.now();
    this.end = this.started + turn.duration * 1000;
    this.phase = "Speaking";
    this.capture();
    this.sync();
  }
  async finish(early = false) {
    if (!this.host) {
      this.guestLink?.send({ finish: true });
      return;
    }
    if (!this.active) return;
    this.phase = "Preparing";
    this.poi = "";
    this.progress =
      this.robotTurn || this.timerOnly
        ? "Completing turn…"
        : this.useAI
          ? "Transcribing your speech…"
          : "Saving the recording…";
    const { role, side, team } = this.current;
    let clip: Blob | undefined;
    const entry: Speech = {
      role,
      team,
      side,
      seconds: Math.ceil((Date.now() - this.started) / 1000),
      text: this.spoken,
      synthetic: this.robotTurn,
      speaker: this.robotTurn
        ? "Virtual speaker"
        : this.ownerOf(this.i) ||
          (this.solo
            ? sides[side]
            : this.mine === side
              ? this.name
              : this.peer.name),
      highlights: this.highlights,
    };
    this.spoken = "";
    this.sync();
    if (this.robotTurn) silence();
    if (this.recorder && !this.timerOnly) {
      const rec = this.recorder;
      this.recorder = undefined;
      await new Promise<void>((done) => {
        rec.onstop = () => done();
        rec.stop();
      });
      this.audioNodes.forEach((node) => node.disconnect());
      rec.stream.getTracks().forEach((t) => t.stop());
      const audio = new Blob(this.clips, { type: rec.mimeType });
      clip = audio;
      const key = this.id + "-" + this.i;
      try {
        await storage(key, audio);
        entry.clip = key;
      } catch (e) {
        this.tell(error(e));
      }
      if (this.useAI && !this.robotTurn && audio.size) {
        const form = new FormData();
        form.append(
          "file",
          audio,
          "speech." +
            (audio.type.includes("mp4")
              ? "mp4"
              : audio.type.includes("ogg")
                ? "ogg"
                : "webm"),
        );
        form.append("motion", chosen(this.c).title);
        try {
          entry.text = (await api("transcribe", form)).text;
        } catch (e) {
          this.tell(error(e));
        }
      }
    }
    if (this.disposed) return;
    if (!early && this.useAI && !entry.text.trim()) {
      if (entry.clip) {
        this.failedAudio = await storage(entry.clip).catch(() => undefined);
        await storage(entry.clip, null).catch(() => {});
      }
      this.phase = "Ready";
      this.sync();
      this.tell(
        "No transcript. Check your mic and AI connection, then repeat this speech.",
      );
      return;
    }
    this.failedAudio = undefined;
    if (clip?.size) this.uploads.set("audio&turn=" + this.i, clip);
    this.log.push(entry);
    this.persist();
    if (early) {
      this.complete();
      return;
    }
    if (this.c.judge === "AI judge" && entry.text && !entry.synthetic) {
      this.setProgress("The judge is weighing your reasoning…");
      try {
        entry.feedback = this.reaction = (
          await api("reaction", this.data())
        ).text;
      } catch (e) {
        this.tell(error(e));
      }
    }
    if (this.disposed) return;
    this.publish();
    if (this.i + 1 < this.rounds.length) {
      this.i++;
      this.phase = "Ready";
      this.sync();
      if (this.robotTurn) void this.begin();
    } else await this.review();
  }
  async review() {
    if (!this.host) return;
    if (this.c.judge !== "AI judge") {
      this.phase = "Review";
      this.sync();
      return;
    }
    if (this.c.judge === "AI judge") {
      this.phase = "Preparing";
      this.setProgress("The judge is comparing both cases…");
      this.sync();
      if (
        this.log.some((s) => !s.text) ||
        this.log.length !== this.rounds.length
      )
        this.verdict =
          "No decision. Some speeches are missing or could not be transcribed.";
      else
        try {
          this.verdict = (await api("judge", this.data())).text;
          this.ballot = judged(this.c.f, this.verdict);
        } catch (e) {
          this.verdict = "Decision unavailable. " + error(e);
        }
    }
    this.complete();
  }
  complete() {
    this.phase = "Complete";
    this.publish();
    this.persist();
    this.sync();
    this.stopMedia();
    if (
      this.verdict &&
      this.c.judge === "AI judge" &&
      !this.verdict.startsWith("Decision unavailable")
    )
      say(this.verdict, true).catch(() => {});
  }
  persist() {
    const round = {
      id: this.id,
      date: new Date().toISOString(),
      log: this.log,
      c: this.c,
      verdict: this.verdict,
      ballot: this.ballot,
    };
    this.history = [round, ...this.history.filter((r) => r.id !== this.id)];
    try {
      localStorage.setItem("rounds", JSON.stringify(this.history));
    } catch {
      this.tell("History is full. Download the audio before leaving.");
    }
  }
  async remove(r: Round) {
    localStorage.removeItem("floorline:review:" + r.id);
    for (const s of r.log) if (s.clip) await storage(s.clip, null);
    this.history = this.history.filter((h) => h.id !== r.id);
    localStorage.setItem("rounds", JSON.stringify(this.history));
    this.draw();
  }
  stopMedia() {
    this.local?.getTracks().forEach((t) => t.stop());
    this.local = undefined;
    this.cam = this.mic = false;
    this.attach();
    this.sync();
  }
  reset() {
    silence();
    this.i = 0;
    this.log = [];
    this.timerOnly = false;
    this.phase = "Lobby";
    this.verdict = "";
    this.reaction = "";
    this.points = [0, 0];
    this.sync();
  }
  dispose() {
    this.disposed = true;
    clearTimeout(this.roomSyncTimer);
    clearInterval(this.roomHeartbeat);
    clearInterval(this.watchTimer);
    this.local?.getTracks().forEach((t) => t.stop());
    Object.values(this.links).forEach((link) => link.close());
    this.spectatorLinks.forEach((link) => link.close());
    this.spectatorLinks.clear();
    this.watchLink?.close();
    this.ctx?.close();
    silence();
  }
}
