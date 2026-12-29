"use client";
import {
  Top,
  Foot,
  Home,
  Library,
  Setup,
  Chamber,
  ClubPages,
  type Club,
} from "./Club";
import { Sessions, BallotForm, Scores, Account } from "./Community";
import OnboardingFlow from "./OnboardingFlow";
import { api, silence, say, storage } from "./media";
import {
  chosen,
  classifyMotion,
  formats,
  clock,
  order,
  tips,
  sides,
  slotTeamIndex,
  teamList,
  teamInfoFor,
  roleGuideFor,
  ALL_ROLE_GUIDES,
  AP_BP_COMPARISON,
  DEBATE_GLOSSARY,
  COMMON_MISTAKES,
  PRE_ROUND_CHECKLIST,
  type Round,
  type Speech,
  type TeamKey,
} from "./debate";
import { getSaved, toggleSaved } from "./library";
import {
  useEffect,
  useReducer,
  useState,
  useRef,
  type ReactNode,
} from "react";
import {
  Maximize2,
  Minimize2,
  Mic,
  MicOff,
  Video,
  VideoOff,
  BookOpen,
  Bookmark,
  ChevronDown,
  Settings2,
  Play,
  Users,
  Timer,
  ScrollText,
  X,
  Check,
  Landmark,
  ExternalLink,
  Headphones,
  Hand,
  Info,
  Pause,
  Download,
  Flag,
  Gavel,
  ShieldCheck,
  ArrowLeftRight,
  Eye,
  UserX,
  Lock,
  Unlock,
  LogOut,
  Plus,
  SkipForward,
  AlertTriangle,
  CircleDot,
  Square,
  Bell,
  BellOff,
  RefreshCw,
} from "lucide-react";
import { Studio } from "./studio";
import { RoundAnalysis } from "./RoundAnalysis";
import {
  isBellsEnabled,
  playBookmark,
  playClick,
  playSuccess,
  setBellsEnabled,
} from "./sounds";

function Film({
  stream,
  show,
  muted = true,
}: {
  stream?: MediaStream;
  show: boolean;
  muted?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!stream) {
      el.srcObject = null;
      return;
    }
    const attach = () => {
      const vTracks = stream
        .getVideoTracks()
        .filter((t) => t.readyState !== "ended");
      // Dedicated video-only stream prevents muted <video> from interfering with <audio> playback
      el.srcObject = vTracks.length ? new MediaStream(vTracks) : null;
      if (vTracks.length) el.play().catch(() => {});
    };
    attach();
    const onTrackChange = () => attach();
    stream.addEventListener("addtrack", onTrackChange);
    stream.addEventListener("removetrack", onTrackChange);
    const vTracks = stream.getVideoTracks();
    vTracks.forEach((t) => t.addEventListener("unmute", onTrackChange));
    return () => {
      stream.removeEventListener("addtrack", onTrackChange);
      stream.removeEventListener("removetrack", onTrackChange);
      vTracks.forEach((t) => t.removeEventListener("unmute", onTrackChange));
    };
  }, [stream, show]);
  return (
    <video
      ref={ref}
      style={{ opacity: show ? 1 : 0 }}
      autoPlay
      muted={muted}
      playsInline
    />
  );
}

function RemoteAudio({
  stream,
  muted,
  unlockSeq,
  onBlocked,
}: {
  stream: MediaStream;
  muted: boolean;
  unlockSeq: number;
  onBlocked: (blocked: boolean) => void;
}) {
  const ref = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const tryPlay = () => {
      el.muted = muted;
      el.volume = 1;
      if (muted) return;
      const p = el.play();
      if (p && typeof p.then === "function") {
        p.then(() => onBlocked(false)).catch((err: unknown) => {
          const name = (err as { name?: string })?.name || "";
          if (name === "NotAllowedError") onBlocked(true);
        });
      }
    };

    const syncAudioOnlyStream = () => {
      const aTracks = stream
        .getAudioTracks()
        .filter((t) => t.readyState !== "ended");
      // Dedicated audio-only stream so toggling remote camera video NEVER interrupts audio!
      if (aTracks.length > 0) {
        const cur = el.srcObject as MediaStream | null;
        const curIds = cur
          ? cur
              .getAudioTracks()
              .map((t) => t.id)
              .join(",")
          : "";
        const nextIds = aTracks.map((t) => t.id).join(",");
        if (!cur || curIds !== nextIds) {
          el.srcObject = new MediaStream(aTracks);
        }
      } else {
        el.srcObject = stream;
      }
      tryPlay();
    };

    syncAudioOnlyStream();

    const wiredTracks = new Set<MediaStreamTrack>();
    const wireTracks = () => {
      for (const t of stream.getAudioTracks()) {
        if (!wiredTracks.has(t)) {
          wiredTracks.add(t);
          t.addEventListener("unmute", tryPlay);
        }
      }
    };
    wireTracks();

    const onAddOrRemove = () => {
      wireTracks();
      syncAudioOnlyStream();
    };

    stream.addEventListener("addtrack", onAddOrRemove);
    stream.addEventListener("removetrack", onAddOrRemove);
    el.addEventListener("canplay", tryPlay);
    el.addEventListener("loadedmetadata", tryPlay);

    return () => {
      stream.removeEventListener("addtrack", onAddOrRemove);
      stream.removeEventListener("removetrack", onAddOrRemove);
      el.removeEventListener("canplay", tryPlay);
      el.removeEventListener("loadedmetadata", tryPlay);
      for (const t of wiredTracks) {
        t.removeEventListener("unmute", tryPlay);
      }
    };
  }, [stream, muted, unlockSeq, onBlocked]);

  return <audio ref={ref} autoPlay muted={muted} playsInline />;
}

function Clip({ id }: { id: string }) {
  const [url, set] = useState("");
  useEffect(() => {
    let u = "";
    let alive = true;
    storage(id).then((blob) => {
      if (blob && alive) {
        u = URL.createObjectURL(blob);
        set(u);
      }
    });
    return () => {
      alive = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [id]);
  return url ? (
    <div className="row">
      <audio controls src={url} />
      <a
        href={url}
        download={"floorline-" + id}
        aria-label="Download recording"
      >
        <Download />
      </a>
    </div>
  ) : (
    <small>Recording unavailable on this device</small>
  );
}

function Log({ log, local }: { log: Speech[]; local: boolean }) {
  return (
    <>
      {log.map((sp, i) => (
        <div className="entry" key={i}>
          <div className="row">
            <strong>
              {sp.role}
              {sp.speaker && " · " + sp.speaker}
            </strong>
            <small>{clock(sp.seconds)}</small>
          </div>
          {local && sp.clip && <Clip id={sp.clip} />}
          {sp.text && <p>{sp.text}</p>}
          {sp.feedback && <p className="feedback">{sp.feedback}</p>}
        </div>
      ))}
    </>
  );
}

function Select({
  label,
  value,
  options,
  on,
  icon,
  disabled = false,
}: {
  label: string;
  value: string;
  options: string[];
  on: (value: string) => void;
  icon: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className="setting">
      <span>{label}</span>
      <div className="select">
        {icon}
        <select
          aria-label={label}
          value={value}
          disabled={disabled}
          onChange={(e) => on(e.target.value)}
        >
          {options.map((opt) => (
            <option key={opt}>{opt}</option>
          ))}
        </select>
        <ChevronDown />
      </div>
    </label>
  );
}

function Popup({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="inner">
        <div className="row spread">
          <h2>{title}</h2>
          <button aria-label="Close dialog" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export default function Portal({
  view,
  homeExtra,
}: {
  view: string;
  homeExtra?: ReactNode;
}) {
  const [club, setClub] = useState<Club>();
  const [saved, updateSaved] = useState<string[]>([]);
  const [ready, loaded] = useState(false);
  const [, draw] = useReducer((x) => x + 1, 0);
  const [s] = useState(() => new Studio(draw));
  const [modal, setModal] = useState("");
  const [leaveTarget, setLeaveTarget] = useState("/sessions");
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState(0);
  const [record, setRecord] = useState<Round>();
  const [wide, setWide] = useState(false);
  const [sound, setSound] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [audioUnlockSeq, setAudioUnlockSeq] = useState(0);
  const [now, setNow] = useState(0);
  const [swapA, setSwapA] = useState(0);
  const [swapB, setSwapB] = useState(1);
  const [startWithPrep, setStartWithPrep] = useState(false);
  const [prepDraft, setPrepDraft] = useState("");
  const [bellsOn, setBellsOn] = useState(true);
  const [guideTab, setGuideTab] = useState<
    "formats" | "roles" | "glossary" | "checklist"
  >("formats");
  const [checkedReady, setCheckedReady] = useState<number[]>([]);
  const prepSaveTimer = useRef<number | undefined>(undefined);
  const prepEditing = useRef(false);

  useEffect(() => {
    setBellsOn(isBellsEnabled());
  }, []);

  // Automatically unlock browser room audio & voice activity monitor on any user gesture or media hardware toggle
  useEffect(() => {
    if (view !== "room") return;
    const unlock = () => {
      s.vad.resume();
      setAudioUnlockSeq((n) => n + 1);
      setAudioBlocked(false);
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    window.addEventListener("iubdc:unlock-audio", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("iubdc:unlock-audio", unlock);
    };
  }, [s, view]);

  // Sync incoming team prep notes when user isn't actively typing
  useEffect(() => {
    if (!prepEditing.current && s.myPrepNote !== prepDraft) {
      setPrepDraft(s.myPrepNote);
    }
  }, [s.myPrepNote]);

  useEffect(() => {
    const qs = new URLSearchParams(location.search);
    const idParam = qs.get("room") || qs.get("watch") || qs.get("member") || "";
    const savedId = sessionStorage.getItem("roomId") || "";
    if (view === "room" && !idParam && !savedId) {
      location.replace("/sessions");
      return;
    }
    updateSaved(getSaved());
    let alive = true;

    api("club", {
      action: "read",
      directory: view === "profile",
      community: view === "profile" || view === "debaters",
      tournaments: view === "tournaments" || view === "profile",
    })
      .then((d) => {
        if (!alive) return;
        setClub(d);
        if (d.me) {
          s.myUid = d.me.uid;
          s.name = d.me.display;
        }
        s.draw();
      })
      .catch((e) => {
        if (!alive) return;
        setClub({
          me: undefined as any,
          people: [],
          fellows: [],
          events: [],
          entries: [],
          fixtures: [],
        });
        if (view === "profile" || view === "tournaments") s.tell(e.message);
      });

    s.init().then(() => {
      if (!alive) return;
      setStartWithPrep(s.prep);
      loaded(true);
    });

    const timer =
      view === "room"
        ? setInterval(() => {
            s.tick();
            if (s.poi) setNow(Date.now());
          }, 250)
        : undefined;
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
      s.dispose();
    };
  }, [s, view]);

  // Warn before leaving an active debate room (tab close, refresh, or clicking site navigation links)
  useEffect(() => {
    if (view !== "room") return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (s.inActiveRoom) {
        e.preventDefault();
        e.returnValue =
          "If you leave this debate room, you will be marked outside the chamber.";
      }
    };
    const onPageHide = () => {
      if (s.inActiveRoom) s.notifyLeavePeer();
    };
    const onLinkClick = (e: MouseEvent) => {
      if (!s.inActiveRoom) return;
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank") return;
      const href = anchor.getAttribute("href") || "";
      if (
        !href ||
        href.startsWith("#") ||
        href.startsWith("tel:") ||
        href.startsWith("mailto:") ||
        href.startsWith("/room")
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      setLeaveTarget(href);
      setModal("Leave room warning");
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("click", onLinkClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("click", onLinkClick, true);
    };
  }, [s, view]);

  const { c, phase, current: t, active } = s;
  const m = chosen(c);
  const lobby = phase === "Lobby";
  const done = phase === "Complete";
  const live = !lobby && !done;
  const close = () => setModal("");
  const run = async (fn: () => Promise<any>) => {
    try {
      setBusy(true);
      await fn();
    } catch (e) {
      s.tell(e instanceof Error ? e.message : "Unable to complete action.");
    } finally {
      setBusy(false);
    }
  };
  const showRules = () => {
    setRules(c.f);
    setModal("Format guide");
  };
  const bookmark = (i: number) => (
    <button
      className={"icon " + (s.saved.includes(i) ? "saved" : "")}
      aria-label={s.saved.includes(i) ? "Unsave motion" : "Save motion"}
      title={s.saved.includes(i) ? "Unsave motion" : "Save motion"}
      onClick={() => {
        if (s.saved.includes(i)) playClick();
        else playBookmark();
        s.bookmark(i);
      }}
    >
      <Bookmark fill={s.saved.includes(i) ? "currentColor" : "none"} />
    </button>
  );

  const mic = () => run(() => s.media("mic"));
  const camera = () => run(() => s.media("cam"));
  const localMedia = (kind: "mic" | "cam") => {
    const audio = kind === "mic";
    const on = s[kind];
    const micLocked = audio && !s.canUnmute && !on;
    const camLocked = !audio && !s.canShowCam && !on;
    const locked = micLocked || camLocked;
    const label = audio
      ? micLocked
        ? "Microphones locked by Judge"
        : on
          ? "Mute microphone"
          : "Enable microphone"
      : camLocked
        ? "Camera opens on your speaking turn"
        : on
          ? "Turn camera off"
          : "Turn camera on";
    return (
      <button
        className={"circle " + (on ? "enabled" : "")}
        aria-label={label}
        title={label}
        disabled={locked || busy}
        onClick={audio ? mic : camera}
      >
        {audio ? (
          micLocked ? (
            <Lock />
          ) : on ? (
            <Mic />
          ) : (
            <MicOff />
          )
        ) : on ? (
          <Video />
        ) : (
          <VideoOff />
        )}
      </button>
    );
  };

  // Resolve active speaker card per side (0 = Government, 1 = Opposition)
  // Shows the active speaker's real profile picture when camera is off, and live face when camera is on!
  const card = (side: number) => {
    const sideSlotEntries = Object.entries(s.roster).filter(
      ([k]) => Number(k) % 2 === side,
    );
    const activeTurnOwner =
      t.side === side
        ? t.role.includes("reply")
          ? s.replyOwnerForSide(side as 0 | 1) || sideSlotEntries[0]?.[1]
          : s.slotOwner(s.i)
        : undefined;
    const onlineSidePeers = sideSlotEntries
      .map(([, v]) => s.peers.find((p) => p.uid === v.uid))
      .filter((p): p is NonNullable<typeof p> => !!p);
    const primaryUid =
      activeTurnOwner?.uid ||
      onlineSidePeers.find((p) => p.cam)?.uid ||
      onlineSidePeers[0]?.uid ||
      sideSlotEntries[0]?.[1]?.uid ||
      "";
    const isMe = !!primaryUid && primaryUid === s.myUid;
    const peerInfo = primaryUid
      ? s.peers.find((p) => p.uid === primaryUid)
      : undefined;
    const stream = isMe
      ? s.local
      : primaryUid
        ? s.mesh.getStreamForUid(primaryUid, s.peers)
        : undefined;
    // During Prep, NEVER leak another team's live camera/mic/speaking indicator into a debater's card!
    const primaryTeam = primaryUid ? s.teamOfUid(primaryUid) : -1;
    const hiddenInPrep =
      phase === "Prep" &&
      !s.canControl &&
      (s.isAudience || s.myTeam === -1 || primaryTeam !== s.myTeam);
    // Camera-on-turn: during Speaking/Ready, only show live video on the side whose turn it is
    const sideAllowedCam =
      !hiddenInPrep &&
      (phase === "Lobby" ||
        phase === "Prep" ||
        phase === "Review" ||
        t.side === side);
    const camOn =
      sideAllowedCam && (isMe ? s.cam && s.canShowCam : !!peerInfo?.cam);
    const micOn = hiddenInPrep
      ? false
      : isMe
        ? s.mic && s.canUnmute
        : !!peerInfo?.mic;
    const avatarSrc = s.avatarUrl(primaryUid);
    const displayName =
      (activeTurnOwner?.name &&
        (activeTurnOwner.uid === s.myUid
          ? activeTurnOwner.name + " (you)"
          : activeTurnOwner.name)) ||
      (primaryUid &&
        (primaryUid === s.myUid
          ? s.name + " (you)"
          : sideSlotEntries.find(([, v]) => v.uid === primaryUid)?.[1]?.name ||
            peerInfo?.display)) ||
      "Open bench";
    const speaking = active && (t.side === side || s.poi === "accepted");
    const voiceActive = !hiddenInPrep && !!primaryUid && s.isTalking(primaryUid);
    const badgeLabel =
      c.f === 2
        ? (primaryTeam >= 0 ? teamInfoFor(2, primaryTeam)?.name : undefined) ||
          (t.side === side ? t.team : undefined) ||
          (side === 0 ? "Government Bench" : "Opposition Bench")
        : sides[side];
    return (
      <article
        key={side}
        className={
          "person p" +
          side +
          (speaking ? " speaking" : "") +
          (voiceActive ? " discordSpeaking" : "")
        }
      >
        <div className="portrait">
          {avatarSrc ? (
            <img
              className="memberPortrait"
              alt={displayName}
              src={avatarSrc}
            />
          ) : (
            <img alt="" src="/speakers.webp" />
          )}
        </div>
        <Film stream={stream} show={camOn} muted />
        <div className="shade" />
        <div className="badge">
          {side ? <Flag /> : <Landmark />}
          {badgeLabel}
        </div>
        {voiceActive && (
          <div className="speakingPill" aria-label="Currently speaking">
            <i /> Speaking
          </div>
        )}
        <div className="foot">
          <strong>{displayName}</strong>
          {voiceActive || speaking ? (
            <div className={"wave" + (voiceActive ? " greenWave" : "")}>
              {[1, 2, 3, 4, 5].map((i) => (
                <i key={i} />
              ))}
            </div>
          ) : micOn ? (
            <Mic />
          ) : (
            <MicOff />
          )}
        </div>
      </article>
    );
  };

  // Judge seat video + profile photo + mic indicator
  const judgePeer = s.judgeUid
    ? s.peers.find((p) => p.uid === s.judgeUid)
    : undefined;
  const judgeStream = s.isJudge
    ? s.local
    : s.judgeUid
      ? s.mesh.getStreamForUid(s.judgeUid, s.peers)
      : undefined;
  const judgeCamOn = s.isJudge ? s.cam : !!judgePeer?.cam;
  const judgeMicOn = s.isJudge ? s.mic : !!judgePeer?.mic;
  const judgeAvatar = s.avatarUrl(s.judgeUid);
  const judgeLabel = s.isJudge
    ? `${s.name} (Judge · you)`
    : s.judgeUid
      ? `Judge · ${s.judgeName}`
      : "Judge seat open";
  const judgeTalking = !!s.judgeUid && s.isTalking(s.judgeUid);
  const judgeView = (
    <div
      className={
        "judgeSeat" +
        (judgeCamOn || judgeAvatar ? " hasVideo" : "") +
        (judgeTalking ? " discordSpeaking" : "")
      }
    >
      {judgeAvatar && !judgeCamOn && (
        <img className="judgeAvatarBg" alt={judgeLabel} src={judgeAvatar} />
      )}
      {judgeCamOn && <Film stream={judgeStream} show={judgeCamOn} muted />}
      <div className="judgeTag">
        {judgeTalking ? <span className="speakDot" /> : <Gavel />}
        <span>{judgeLabel}</span>
        {judgeMicOn && <Mic size={13} />}
      </div>
    </div>
  );

  // Deduplicated participant roster (online peers + seated members)
  const uniqueParticipants = (() => {
    const map = new Map<
      string,
      {
        uid: string;
        display: string;
        club_role: string;
        room_role: string;
        mic: boolean;
        cam: boolean;
        online: boolean;
        slots: number[];
        stream?: MediaStream;
      }
    >();
    for (const p of s.peers) {
      const existing = map.get(p.uid);
      const isMe = p.uid === s.myUid;
      const peerStream = isMe
        ? s.local
        : s.mesh.getStream(p.peer_id) ||
          s.mesh.getStreamForUid(p.uid, s.peers);
      if (!existing) {
        map.set(p.uid, {
          uid: p.uid,
          display: p.display,
          club_role: p.club_role,
          room_role: p.room_role,
          mic: isMe ? s.mic && s.canUnmute : p.mic,
          cam: isMe ? s.cam && s.canShowCam : p.cam,
          online: true,
          slots: [],
          stream: peerStream,
        });
      } else {
        existing.mic = existing.mic || (isMe ? s.mic && s.canUnmute : p.mic);
        existing.cam = existing.cam || (isMe ? s.cam && s.canShowCam : p.cam);
        if (!existing.stream && peerStream) existing.stream = peerStream;
      }
    }
    for (const [k, v] of Object.entries(s.roster)) {
      const idx = Number(k);
      let entry = map.get(v.uid);
      if (!entry) {
        entry = {
          uid: v.uid,
          display: v.name,
          club_role: "member",
          room_role: "speaker",
          mic: false,
          cam: false,
          online: false,
          slots: [],
        };
        map.set(v.uid, entry);
      }
      entry.slots.push(idx);
    }
    if (s.judgeUid && !map.has(s.judgeUid)) {
      map.set(s.judgeUid, {
        uid: s.judgeUid,
        display: s.judgeName || "Judge",
        club_role: "member",
        room_role: "judge",
        mic: false,
        cam: false,
        online: false,
        slots: [],
      });
    }
    return Array.from(map.values());
  })();

  const activeMediaTiles = uniqueParticipants.filter((p) => {
    if (!p.online || p.room_role === "audience") return false;
    if (phase !== "Prep") return true;
    const pIsCtrl =
      p.uid === s.judgeUid || ["admin", "super"].includes(p.club_role);
    if (s.canControl) {
      if (pIsCtrl || s.judgePrepChannel === "all") return true;
      return s.teamKeyOfUid(p.uid) === s.judgePrepChannel;
    }
    if (s.isAudience || s.myTeam === -1) return false;
    if (pIsCtrl) return true;
    return s.teamOfUid(p.uid) === s.myTeam;
  });
  const peerById = new Map(s.peers.map((p) => [p.peer_id, p]));
  const remoteAudioStreams = s.mesh.allRemoteStreams(s.peerId);
  const isMyFloorTurn = s.isMyFloorTurn;
  const myClubAdmin = ["admin", "super"].includes(club?.me?.role || "");
  const motionFrame = classifyMotion(m.title);
  const myRoleGuide =
    s.mySlots.length > 0 ? roleGuideFor(c.f, s.mySlots[0]) : null;
  const currentFloorGuide = live ? roleGuideFor(c.f, s.i) : null;
  const myPoiOffered =
    !!s.myUid && s.poiOffers.some((o) => o.uid === s.myUid);
  const mySeatedSide =
    s.mySlots.length > 0 ? s.mySlots[0] % 2 : -1;
  const canOfferPoi =
    active &&
    t.poi &&
    s.window &&
    !s.isJudge &&
    !s.isAudience &&
    !s.activePoi &&
    mySeatedSide !== -1 &&
    mySeatedSide !== t.side;
  const canRespondPoi = active && t.poi && (isMyFloorTurn || s.canControl);
  const activePoiLeft = s.activePoi
    ? Math.max(0, Math.ceil((s.activePoi.until - (now || Date.now())) / 1000))
    : 0;
  const myStatusLabel = s.isJudge
    ? "Judge"
    : s.isAdminInRoom
      ? "Moderator"
      : s.isAudience
        ? "Audience"
        : s.myTeamInfo
          ? c.f === 2
            ? `${s.myTeamInfo.name} (${s.myTeamInfo.code})`
            : s.myTeamInfo.name
          : "Lobby";

  return (
    <>
      <Top view={view} name={s.name} me={club?.me} />
      <OnboardingFlow
        view={view}
        club={club}
        setClub={setClub}
        onProfileSaved={(displayName) => {
          s.name = displayName;
          s.draw();
        }}
      />
      {view === "" ? (
        <>
          <Home me={club?.me} />
          {homeExtra}
        </>
      ) : view === "motions" ? (
        <Library club={club} />
      ) : !club ? (
        <div className="blank">Checking session…</div>
      ) : !club.me ? (
        <>
          <section className="intro">
            <div className="wrap">
              <h1>Sign in</h1>
              <p>Sign in with your IUBDC account or Google (@gmail.com or .edu email)</p>
            </div>
          </section>
          <main className="wrap community">
            <Account />
          </main>
        </>
      ) : view === "sessions" ? (
        <Sessions club={club} />
      ) : view === "setup" ? (
        <Setup s={s} club={club} rules={showRules} />
      ) : view !== "room" ? (
        <ClubPages
          view={view}
          s={s}
          club={club}
          setClub={setClub}
          review={(r) => {
            setRecord(r);
            setModal("Round analysis");
          }}
        />
      ) : !ready ? (
        <div className="blank">Opening chamber…</div>
      ) : s.roomClosed || s.kicked ? (
        <main className="wrap community">
          <div className="blank">
            <Gavel />
            <h2>
              {s.kicked
                ? "Removed from debate room"
                : "This debate room has closed"}
            </h2>
            <p>
              {s.kicked
                ? "The Judge or Moderator removed you from this session."
                : "Return to Debate Sessions to join or open another chamber."}
            </p>
            <a className="gold" href="/sessions">
              Back to Debate Sessions
            </a>
          </div>
        </main>
      ) : (
        <main className={"wrap roomView" + (wide ? " theater" : "")}>
          {/* Off-screen (NOT display:none!) audio rack so Safari/iOS/Chrome never suspend remote audio */}
          <div
            aria-hidden="true"
            style={{
              position: "fixed",
              left: -9999,
              top: 0,
              width: 1,
              height: 1,
              opacity: 0.001,
              pointerEvents: "none",
              overflow: "hidden",
            }}
          >
            {remoteAudioStreams.map(({ peerId, stream }) => {
              const peer = peerById.get(peerId);
              const muted = peer ? !s.shouldHearPeer(peer) : false;
              return (
                <RemoteAudio
                  key={peerId}
                  stream={stream}
                  muted={muted}
                  unlockSeq={audioUnlockSeq}
                  onBlocked={setAudioBlocked}
                />
              );
            })}
          </div>

          {audioBlocked && (
            <div
              className="panel row spread"
              role="alert"
              style={{
                marginBottom: 12,
                borderColor: "#d18279",
                background: "#fff5f3",
              }}
            >
              <div className="row" style={{ gap: 10 }}>
                <Headphones size={18} />
                <span>
                  <strong>Room sound paused by browser autoplay.</strong> Click
                  Enable sound to hear other debaters.
                </span>
              </div>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  setAudioBlocked(false);
                  setAudioUnlockSeq((n) => n + 1);
                }}
              >
                Enable sound
              </button>
            </div>
          )}

          <div className="row spread title">
            <div className="row">
              <h1>Debate room</h1>
              <span className={"status " + (live ? "live" : "")}>
                <i />
                {myStatusLabel} · {active ? (s.overtime > 0 ? "Overtime" : "Live") : phase}
              </span>
              {s.meshStats.total > 0 && (
                <span
                  className={
                    "status " +
                    (s.meshStats.connected === s.meshStats.total ? "live" : "")
                  }
                  title="Live peer-to-peer WebRTC audio connection status"
                >
                  <i />
                  {s.meshStats.connected === s.meshStats.total
                    ? `Audio live (${s.meshStats.connected}/${s.meshStats.total})`
                    : `Connecting audio (${s.meshStats.connected}/${s.meshStats.total})`}
                </span>
              )}
              {s.muteLocked && (
                <span className="status">
                  <Lock size={12} /> Mics locked
                </span>
              )}
            </div>
            <div className="row titleButtons">
              {s.meshStats.total > 0 && (
                <button
                  type="button"
                  title="Reconnect live peer-to-peer audio and camera"
                  onClick={() => {
                    setAudioUnlockSeq((n) => n + 1);
                    s.reconnectAudio();
                  }}
                >
                  <RefreshCw size={15} />
                  Reconnect audio
                </button>
              )}
              <button
                aria-label={wide ? "Exit focus mode" : "Focus mode"}
                title={wide ? "Exit focus mode" : "Focus mode"}
                onClick={() => setWide(!wide)}
              >
                {wide ? <Minimize2 /> : <Maximize2 />}
              </button>
              <button
                onClick={() => {
                  if (s.inActiveRoom) {
                    setLeaveTarget("/sessions");
                    setModal("Leave room warning");
                  } else {
                    s.dispose();
                    location.assign("/sessions");
                  }
                }}
              >
                <LogOut size={16} />
                Leave room
              </button>
            </div>
          </div>

          <section className="banner">
            <div className="eyebrow">
              <ScrollText />
              Round motion
              {motionFrame && (
                <span
                  className="motionTypePill"
                  title={motionFrame.burden}
                >
                  {motionFrame.code} · {motionFrame.label}
                </span>
              )}
            </div>
            <h2>{m.title}</h2>
            {motionFrame && (
              <small className="motionBurdenHint">{motionFrame.burden}</small>
            )}
            <div className="row source">
              {m.url ? (
                <a href={m.url} target="_blank" rel="noreferrer">
                  {m.event}
                  <ExternalLink />
                </a>
              ) : (
                <span>{m.event}</span>
              )}
              <b /> {m.round}
              <b />
              {m.topic}
              {m.info && (
                <button
                  className="plain"
                  aria-label="Motion info slide"
                  title="Motion info slide"
                  onClick={() => setModal("Motion context")}
                >
                  <Info />
                </button>
              )}
            </div>
            <div className="bannerActions">
              {c.selected ? (
                <button
                  aria-label="Bookmark"
                  onClick={() => updateSaved(toggleSaved(c.selected!.id))}
                >
                  <Bookmark
                    fill={
                      saved.includes(c.selected.id) ? "currentColor" : "none"
                    }
                  />
                </button>
              ) : (
                bookmark(c.m)
              )}
            </div>
          </section>

          <div className="layout">
            <div className="floor">
              {/* Sticky Real-Time Synchronized Floor Clock Bar (visible to every speaker at all times!) */}
              {live && phase !== "Review" && (
                <div
                  className={
                    "liveClockStrip" +
                    (s.overtime > 0
                      ? " isOvertime"
                      : active && s.remaining <= 60
                        ? " isWarning"
                        : phase === "Prep"
                          ? " isPrep"
                          : "")
                  }
                >
                  <div className="liveClockMeta">
                    <span className="liveClockPhase">
                      {phase === "Prep"
                        ? s.prepPaused
                          ? "PREP PAUSED"
                          : "TEAM PREP"
                        : phase === "Ready"
                          ? "UP NEXT"
                          : s.overtime > 0
                            ? "OVERTIME · JUDGE GRACE"
                            : `SPEECH ${s.i + 1} OF ${s.rounds.length}`}
                    </span>
                    <strong>
                      {phase === "Prep"
                        ? c.f === 1
                          ? "30-Minute AP Preparation"
                          : "15-Minute BP Preparation"
                        : `${t.role}${s.ownerOf(s.i) ? " · " + s.ownerOf(s.i) : ""}`}
                    </strong>
                  </div>
                  <div className="liveClockRight">
                    <button
                      type="button"
                      className={"bellToggleBtn" + (bellsOn ? " on" : "")}
                      title={
                        bellsOn
                          ? "Parliamentary bells ON (1:00, 6:00, time up, +0:15 grace) — click to mute"
                          : "Parliamentary bells muted — click to enable"
                      }
                      onClick={() => {
                        const next = !bellsOn;
                        setBellsOn(next);
                        setBellsEnabled(next);
                      }}
                    >
                      {bellsOn ? <Bell size={15} /> : <BellOff size={15} />}
                      <span>{bellsOn ? "Bells on" : "Bells off"}</span>
                    </button>
                    <div className="liveClockDigits" aria-live="off">
                      <Timer size={18} />
                      <span>
                        {s.overtime > 0
                          ? "+" + clock(s.overtime)
                          : active || phase === "Prep"
                            ? clock(s.remaining)
                            : clock(t.duration)}
                      </span>
                    </div>
                  </div>
                  {active && t.duration > 0 && (
                    <div className="speechProgressWrap" aria-hidden="true">
                      <div className="speechProgressTrack">
                        {t.poi && t.duration >= 180 ? (
                          <>
                            <span
                              className="zoneProtected"
                              style={{ width: `${(60 / t.duration) * 100}%` }}
                            />
                            <span
                              className="zonePoiOpen"
                              style={{
                                width: `${((t.duration - 120) / t.duration) * 100}%`,
                              }}
                            />
                            <span
                              className="zoneProtected"
                              style={{ width: `${(60 / t.duration) * 100}%` }}
                            />
                          </>
                        ) : (
                          <span
                            className="zoneProtected"
                            style={{ width: "100%" }}
                          />
                        )}
                        <i
                          className="speechPlayhead"
                          style={{
                            left: `${Math.min(
                              100,
                              (s.elapsed / t.duration) * 100,
                            )}%`,
                          }}
                        />
                      </div>
                      <div className="speechZoneLabels">
                        {t.poi && t.duration >= 180 ? (
                          <>
                            <span>0:00 Protected</span>
                            <span>1:00–6:00 POIs Open</span>
                            <span>{clock(t.duration)} End</span>
                          </>
                        ) : (
                          <>
                            <span>0:00</span>
                            <span>
                              {t.role.includes("reply")
                                ? "Reply speech · No POIs permitted"
                                : "Standard floor speech"}
                            </span>
                            <span>{clock(t.duration)} End</span>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Prominent Live Floor POI Bar (Always visible above the chamber during live speeches!) */}
              {active && c.f > 0 && (
                <section
                  className={
                    "panel poiFloorBar" +
                    (s.activePoi
                      ? " poiActive"
                      : s.poiOffers.length > 0
                        ? " poiOffered"
                        : s.window
                          ? " poiOpen"
                          : " poiProtected")
                  }
                >
                  <div className="row spread" style={{ flexWrap: "wrap", gap: 10 }}>
                    <div className="poiStatusMeta">
                      {!t.poi ? (
                        <>
                          <Lock size={15} />
                          <strong>Reply speech — POIs are not permitted</strong>
                        </>
                      ) : s.activePoi ? (
                        <>
                          <Hand size={16} />
                          <strong>
                            POI Accepted: {s.activePoi.name} (
                            {s.activePoi.teamCode}) · {activePoiLeft}s left
                          </strong>
                          <small>
                            Main speech clock continues ·{" "}
                            {s.activePoi.uid === s.myUid
                              ? "Unmute your mic now to deliver your brief question!"
                              : "Brief 15-second question/comment"}
                          </small>
                        </>
                      ) : !s.window ? (
                        <>
                          <Lock size={15} />
                          <strong>
                            Protected time (
                            {s.elapsed < 60
                              ? "First minute · 0:00–1:00"
                              : "Final minute · 6:00–7:00"}
                            )
                          </strong>
                          <small>POIs are closed right now.</small>
                        </>
                      ) : (
                        <>
                          <Hand size={16} />
                          <strong>POIs Open (1:00–6:00)</strong>
                          <small>
                            {c.f === 2
                              ? "Opposite-bench teams may offer a POI (same-bench POIs barred)."
                              : "Opposing team may offer a brief 15s POI."}
                          </small>
                        </>
                      )}
                    </div>

                    <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
                      {s.activePoi &&
                        (canRespondPoi || s.activePoi.uid === s.myUid) && (
                          <button
                            type="button"
                            className="danger"
                            disabled={busy}
                            onClick={() => run(() => s.point("endPoi"))}
                          >
                            End POI
                          </button>
                        )}
                      {myPoiOffered ? (
                        <button
                          type="button"
                          className="plain"
                          disabled={busy}
                          onClick={() => run(() => s.point("withdraw"))}
                        >
                          <Hand size={15} />
                          Lower hand (Withdraw POI)
                        </button>
                      ) : canOfferPoi ? (
                        <button
                          type="button"
                          className="primary poiOfferBtn"
                          disabled={busy}
                          onClick={() => run(() => s.point("offer"))}
                        >
                          <Hand size={15} />
                          Offer POI
                        </button>
                      ) : null}
                      {active &&
                        t.poi &&
                        s.window &&
                        !s.isJudge &&
                        !s.isAudience &&
                        mySeatedSide === t.side &&
                        !isMyFloorTurn &&
                        c.f === 2 && (
                          <small className="poiSameBenchNote">
                            Same bench as speaker — cannot offer POI
                          </small>
                        )}
                    </div>
                  </div>

                  {/* Multi-offer POI queue (essential for BP when OO & CO raise hands simultaneously!) */}
                  {t.poi && s.poiOffers.length > 0 && !s.activePoi && (
                    <div className="poiQueueList">
                      <div className="row spread">
                        <small>
                          <strong>
                            {s.poiOffers.length} POI
                            {s.poiOffers.length > 1 ? "s" : ""} offered
                          </strong>
                        </small>
                        {canRespondPoi && s.poiOffers.length > 1 && (
                          <button
                            type="button"
                            className="plain"
                            disabled={busy}
                            onClick={() => run(() => s.point("declineAll"))}
                          >
                            Decline all
                          </button>
                        )}
                      </div>
                      <div className="poiOfferChips">
                        {s.poiOffers.map((offer) => (
                          <div key={offer.uid} className="poiOfferChip">
                            <span>
                              <Hand size={13} />{" "}
                              <strong>{offer.name}</strong>{" "}
                              <em>({offer.teamCode})</em>
                            </span>
                            {canRespondPoi && (
                              <div className="row" style={{ gap: 6 }}>
                                <button
                                  type="button"
                                  className="greenBtn"
                                  disabled={busy}
                                  onClick={() =>
                                    run(() => s.point("accept", offer.uid))
                                  }
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  className="plain"
                                  disabled={busy}
                                  onClick={() =>
                                    run(() => s.point("decline", offer.uid))
                                  }
                                >
                                  Decline
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {t.poi &&
                    (s.poiStats.offered > 0 || s.poiStats.accepted > 0) && (
                      <div className="poiStatsFoot">
                        <small>
                          This speech: {s.poiStats.offered} offered ·{" "}
                          {s.poiStats.accepted} accepted ·{" "}
                          {s.poiStats.declined} declined
                        </small>
                      </div>
                    )}
                </section>
              )}

              {/* Optional AP 3-Motion Veto Draw Panel (in Lobby before prep starts) */}
              {lobby && c.f === 1 && s.veto?.active && (
                <section className="panel vetoPanel">
                  <div className="row spread">
                    <h3>
                      <ScrollText size={16} />
                      AP 3-Motion Veto Draw
                    </h3>
                    <span className="roomBadge live">
                      {s.veto.govVeto === null && s.veto.oppVeto === null
                        ? "Both teams veto 1 motion"
                        : s.veto.govVeto === null
                          ? "Waiting for Government veto"
                          : "Waiting for Opposition veto"}
                    </span>
                  </div>
                  <p>
                    Government vetoes 1 motion and Opposition vetoes 1 motion.
                    The remaining motion automatically becomes the round motion.
                  </p>
                  <div className="vetoList">
                    {s.veto.motions.map((vm, idx) => {
                      const vetoedByGov = s.veto!.govVeto === idx;
                      const vetoedByOpp = s.veto!.oppVeto === idx;
                      const isVetoed = vetoedByGov || vetoedByOpp;
                      return (
                        <div
                          key={idx}
                          className={"vetoCard" + (isVetoed ? " vetoed" : "")}
                        >
                          <div>
                            <strong>
                              Motion {idx + 1}: {vm.title}
                            </strong>
                            {vm.info && <small>{vm.info}</small>}
                          </div>
                          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                            {vetoedByGov && (
                              <span className="rolePill">Vetoed by Gov</span>
                            )}
                            {vetoedByOpp && (
                              <span className="rolePill">Vetoed by Opp</span>
                            )}
                            {!isVetoed &&
                              mySeatedSide === 0 &&
                              s.veto!.govVeto === null && (
                                <button
                                  type="button"
                                  className="danger"
                                  disabled={busy}
                                  onClick={() => run(() => s.vetoMotion(idx, 0))}
                                >
                                  Veto (Gov)
                                </button>
                              )}
                            {!isVetoed &&
                              mySeatedSide === 1 &&
                              s.veto!.oppVeto === null && (
                                <button
                                  type="button"
                                  className="danger"
                                  disabled={busy}
                                  onClick={() => run(() => s.vetoMotion(idx, 1))}
                                >
                                  Veto (Opp)
                                </button>
                              )}
                            {!isVetoed &&
                              s.canControl &&
                              mySeatedSide === -1 && (
                                <>
                                  {s.veto!.govVeto === null && (
                                    <button
                                      type="button"
                                      className="plain"
                                      disabled={busy}
                                      onClick={() =>
                                        run(() => s.vetoMotion(idx, 0))
                                      }
                                    >
                                      Veto for Gov
                                    </button>
                                  )}
                                  {s.veto!.oppVeto === null && (
                                    <button
                                      type="button"
                                      className="plain"
                                      disabled={busy}
                                      onClick={() =>
                                        run(() => s.vetoMotion(idx, 1))
                                      }
                                    >
                                      Veto for Opp
                                    </button>
                                  )}
                                </>
                              )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
              <Chamber s={s} card={card} judge={judgeView} />

              <div className="tools row spread">
                <div className="row media">
                  {s.canSendMedia ? (
                    <>
                      {localMedia("mic")}
                      {localMedia("cam")}
                      <span className="bar" />
                      {!s.canShowCam && live && (
                        <small>Camera unlocks on your turn</small>
                      )}
                    </>
                  ) : (
                    <small>Audience spectate mode (mic &amp; camera off)</small>
                  )}
                  <button
                    className={"plain" + (s.recording ? " recActive" : "")}
                    title="Record debate audio free on your device (saved in History, zero cloud storage cost)"
                    onClick={() =>
                      run(() =>
                        s.recording
                          ? s.stopLocalRecording()
                          : s.startLocalRecording(
                              active ? `${t.role} highlight` : "Session audio",
                            ),
                      )
                    }
                  >
                    {s.recording ? (
                      <>
                        <Square size={14} /> Stop &amp; save clip
                      </>
                    ) : (
                      <>
                        <CircleDot size={14} /> Record (Free local)
                      </>
                    )}
                  </button>
                  <button
                    className="plain"
                    onClick={() => setModal("Audio & video")}
                  >
                    <Settings2 />
                    Devices
                  </button>
                </div>
                <div className={"row time" + (s.overtime > 0 ? " overtimeText" : "")}>
                  <Timer />
                  {s.overtime > 0
                    ? "+" + clock(s.overtime)
                    : live && phase !== "Ready" && phase !== "Review"
                      ? clock(s.remaining)
                      : clock(t.duration)}
                  <small>
                    {s.overtime > 0
                      ? "overtime"
                      : phase === "Prep"
                        ? s.prepPaused
                          ? "paused"
                          : "prep left"
                        : active
                          ? "left"
                          : live
                            ? ""
                            : "per speech"}
                  </small>
                </div>
              </div>

              {/* 30-min (AP · 2 private lobbies) / 15-min (BP · 4 private rooms) Prep Breakout */}
              {phase === "Prep" && (
                <section className="panel prepBreakout">
                  <div className="row spread">
                    <h3>
                      <Lock size={16} />
                      {c.f === 1
                        ? "30-minute AP Private Prep Lobbies"
                        : "15-minute BP Private Prep Rooms (OG · OO · CG · CO)"}
                    </h3>
                    <span className="roomBadge live">
                      {s.prepPaused ? "Paused · " : ""}
                      {clock(s.remaining)}
                    </span>
                  </div>
                  {s.isAudience ? (
                    <p>
                      {c.f === 2
                        ? "All four competing teams (Opening Gov, Opening Opp, Closing Gov, Closing Opp) are in separate private prep rooms. Full chamber audio opens as soon as prep ends."
                        : "Government and Opposition teams are preparing in separate private breakout lobbies where nobody can overhear. Full chamber audio opens as soon as prep ends."}
                    </p>
                  ) : s.canControl && s.myTeam === -1 ? (
                    <div className="fields">
                      <p>
                        <strong>
                          Judge &amp; Moderator Oversight (Ultimate Access):
                        </strong>{" "}
                        {c.f === 2
                          ? "OG, OO, CG, and CO are isolated into 4 private prep rooms — no team can overhear another. You can listen to all 4 rooms or tune into any specific room:"
                          : "Government and Opposition are isolated into 2 private prep lobbies — neither side can overhear the other. You can listen to both lobbies or tune into either bench:"}
                      </p>
                      <div className="toggle prepChannelBar">
                        {(
                          [
                            [
                              "all",
                              c.f === 2
                                ? "All 4 rooms (Listen to all)"
                                : "Both lobbies (Listen to all)",
                            ],
                            ...teamList(c.f).map((ti) => [
                              ti.key,
                              c.f === 2
                                ? `${ti.code} · ${ti.name}`
                                : `${ti.name} Lobby`,
                            ]),
                          ] as Array<["all" | TeamKey, string]>
                        ).map(([k, lbl]) => (
                          <button
                            key={k}
                            type="button"
                            className={s.judgePrepChannel === k ? "on" : ""}
                            onClick={() => s.setJudgePrepChannel(k)}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                      <div className="prepRoomsOverview">
                        {teamList(c.f).map((ti) => {
                          const membersInRoom = uniqueParticipants.filter(
                            (p) =>
                              p.slots.length > 0 &&
                              slotTeamIndex(c.f, p.slots[0]) === ti.id,
                          );
                          const teamNote = s.allPrepNotes[ti.key] || "";
                          const activeCh =
                            s.judgePrepChannel === "all" ||
                            s.judgePrepChannel === ti.key;
                          return (
                            <div
                              key={ti.key}
                              className={
                                "prepRoomMiniCard" +
                                (activeCh ? " listening" : "")
                              }
                            >
                              <div className="row spread">
                                <strong>
                                  {c.f === 2 ? `${ti.code} · ` : ""}
                                  {ti.name}
                                </strong>
                                <button
                                  type="button"
                                  className="plain"
                                  onClick={() => s.setJudgePrepChannel(ti.key)}
                                >
                                  <Headphones size={13} />
                                  {s.judgePrepChannel === ti.key
                                    ? "Focused"
                                    : "Listen"}
                                </button>
                              </div>
                              <div className="prepMiniPeers">
                                {membersInRoom.length > 0 ? (
                                  membersInRoom.map((p) => (
                                    <span
                                      key={p.uid}
                                      className={
                                        "prepPeerPill" +
                                        (s.isTalking(p.uid) ? " talking" : "")
                                      }
                                    >
                                      {s.isTalking(p.uid) && (
                                        <span className="speakDot" />
                                      )}
                                      {p.display}
                                      {p.online ? (p.mic ? " · mic" : "") : " · away"}
                                    </span>
                                  ))
                                ) : (
                                  <small>No speakers seated yet</small>
                                )}
                              </div>
                              {teamNote && (
                                <details className="prepNotePreview">
                                  <summary>View {ti.code} prep notes</summary>
                                  <pre>{teamNote}</pre>
                                </details>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : s.myTeamInfo ? (
                    <div className="fields">
                      <div className="privateLobbyBanner">
                        <Lock size={16} />
                        <div>
                          <strong>
                            Private {s.myTeamInfo.name}
                            {c.f === 2 ? ` (${s.myTeamInfo.code})` : ""} Prep
                            Lobby
                          </strong>
                          <small>
                            {c.f === 2
                              ? "You are isolated in your team’s private online room. The other 3 competing teams cannot hear your audio, see your camera, or read these notes. Only your partner (and the Judge/Moderator) can listen in."
                              : `You are isolated in the private ${s.myTeamInfo.name} prep lobby. The opposing bench and audience cannot hear your audio, see your camera, or read these notes. Only your teammates (and the Judge/Moderator) can listen in.`}
                          </small>
                        </div>
                      </div>
                      <label>
                        Shared {s.myTeamInfo.name} prep notes (strictly private
                        to your team)
                        <textarea
                          rows={5}
                          maxLength={4000}
                          value={prepDraft}
                          placeholder="Outline your stance, key mechanisms, stakeholder impacts, and speaker split…"
                          onFocus={() => {
                            prepEditing.current = true;
                          }}
                          onBlur={() => {
                            prepEditing.current = false;
                            clearTimeout(prepSaveTimer.current);
                            void s.savePrepNote(prepDraft).catch(() => {});
                          }}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPrepDraft(val);
                            clearTimeout(prepSaveTimer.current);
                            prepSaveTimer.current = window.setTimeout(() => {
                              void s.savePrepNote(val).catch(() => {});
                            }, 500);
                          }}
                        />
                      </label>
                    </div>
                  ) : (
                    <p>
                      Teams are preparing in private isolated breakout rooms.
                      Waiting for the chamber to be called to order.
                    </p>
                  )}
                </section>
              )}

              {/* Multi-participant Live Chamber Strip (Profile photos + active camera; strictly isolated during Prep!) */}
              {activeMediaTiles.length > 0 && (
                <section className="panel liveTilesPanel">
                  <div className="row spread">
                    <h3>
                      {phase === "Prep" ? (
                        <Lock size={16} />
                      ) : (
                        <Users size={16} />
                      )}
                      {phase === "Prep"
                        ? s.canControl
                          ? s.judgePrepChannel === "all"
                            ? `All Prep Rooms (${activeMediaTiles.length} online)`
                            : `Listening: ${teamList(c.f).find((x) => x.key === s.judgePrepChannel)?.name || "Prep Room"} (${activeMediaTiles.length} online)`
                          : `Private ${s.myTeamInfo?.name || "Team"} Prep Room (${activeMediaTiles.length} online)`
                        : `In the chamber (${activeMediaTiles.length} online)`}
                    </h3>
                    <small>
                      {phase === "Prep"
                        ? s.canControl
                          ? "Judge / Moderator live audio monitor"
                          : "Only your team & Judge/Moderator can hear you here"
                        : `${s.peers.length} total · everyone can unmute · camera opens on your turn`}
                    </small>
                  </div>
                  <div className="liveTilesGrid">
                    {activeMediaTiles.map((p) => {
                      const isMe = p.uid === s.myUid;
                      const avatarSrc = s.avatarUrl(p.uid);
                      const pTeamCode =
                        p.slots.length > 0
                          ? teamInfoFor(c.f, slotTeamIndex(c.f, p.slots[0]))
                              ?.code || (p.slots[0] % 2 === 0 ? "Gov" : "Opp")
                          : "";
                      const roleTag =
                        p.uid === s.judgeUid
                          ? "Judge"
                          : ["admin", "super"].includes(p.club_role) &&
                              p.slots.length === 0
                            ? "Moderator"
                            : p.slots.length > 0
                              ? pTeamCode +
                                " · " +
                                p.slots
                                  .map((idx) =>
                                    (s.rounds[idx]?.role || "")
                                      .replace("Government ", "Gov. ")
                                      .replace("Opposition ", "Opp. "),
                                  )
                                  .join(", ")
                              : "Lobby";
                      const isPoiSpeakerNow =
                        active && s.activePoi?.uid === p.uid;
                      const isFloorNow =
                        (active || phase === "Ready") &&
                        (t.role.includes("reply")
                          ? s.replyOwnerForSide(t.side as 0 | 1)?.uid === p.uid
                          : p.slots.includes(s.i));
                      const isTalkingNow = s.isTalking(p.uid);
                      return (
                        <div
                          key={p.uid}
                          className={
                            "liveTile" +
                            (p.cam ? " hasCam" : "") +
                            (p.mic ? " micLive" : "") +
                            (isFloorNow ? " onFloor" : "") +
                            (isPoiSpeakerNow ? " poiSpotlight" : "") +
                            (isTalkingNow ? " discordSpeaking" : "")
                          }
                        >
                          {p.cam && p.stream ? (
                            <Film stream={p.stream} show muted />
                          ) : avatarSrc ? (
                            <img
                              className="liveTileAvatar"
                              alt={p.display}
                              src={avatarSrc}
                            />
                          ) : (
                            <div className="liveTileBlank">
                              <span>
                                {(p.display || "?").slice(0, 1).toUpperCase()}
                              </span>
                            </div>
                          )}
                          {isPoiSpeakerNow && (
                            <div className="poiSpotlightBadge">
                              <Hand size={12} /> Delivering POI · {activePoiLeft}s
                            </div>
                          )}
                          {!isPoiSpeakerNow && isTalkingNow && (
                            <div className="speakingPill small">
                              <i /> Speaking
                            </div>
                          )}
                          <div className="liveTileFoot">
                            <div>
                              <strong>
                                {p.display}
                                {isMe ? " (you)" : ""}
                              </strong>
                              <small>
                                {isFloorNow ? "At floor · " : ""}
                                {roleTag}
                              </small>
                            </div>
                            <span
                              className={
                                "liveTileMic" + (isTalkingNow ? " talking" : "")
                              }
                            >
                              {p.mic ? <Mic size={14} /> : <MicOff size={14} />}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {s.reaction && (
                <div className="reaction" key={s.reaction + s.points.join()}>
                  <Gavel />
                  {s.reaction}
                </div>
              )}

              {live && (
                <div className="row spread marks">
                  Judge highlights{" "}
                  <strong>
                    {c.f === 2
                      ? `OG ${s.teamPoints[0] || 0} · OO ${s.teamPoints[1] || 0} · CG ${s.teamPoints[2] || 0} · CO ${s.teamPoints[3] || 0}`
                      : `${s.points[0]} Gov · ${s.points[1]} Opp`}
                  </strong>
                </div>
              )}

              {/* Collapsible Role Coach Card for your seat / current floor speaker */}
              {(myRoleGuide || currentFloorGuide) && !done && (
                <details className="panel roleCoachCard">
                  <summary>
                    <BookOpen size={15} />
                    <span>
                      Role guide:{" "}
                      <strong>
                        {(live && currentFloorGuide
                          ? currentFloorGuide
                          : myRoleGuide)!.role}
                      </strong>{" "}
                      (
                      {(live && currentFloorGuide
                        ? currentFloorGuide
                        : myRoleGuide)!.team}
                      )
                    </span>
                  </summary>
                  {(() => {
                    const g = (live && currentFloorGuide
                      ? currentFloorGuide
                      : myRoleGuide)!;
                    return (
                      <div className="roleCoachBody">
                        <p>{g.summary}</p>
                        <ul>
                          {g.duties.map((d, idx) => (
                            <li key={idx}>{d}</li>
                          ))}
                        </ul>
                        <small className="roleCoachAvoid">
                          Watch out: {g.avoid}
                        </small>
                      </div>
                    );
                  })()}
                </details>
              )}

              <section className="panel sequence">
                <div className="row spread">
                  <h3>Speaking order</h3>
                  <button className="plain" onClick={showRules}>
                    View rules <BookOpen />
                  </button>
                </div>
                <div className="timeline">
                  {s.rounds.map((o, i) => (
                    <div
                      key={i}
                      className={
                        (i === s.i && !done ? "current " : "") +
                        "step side" +
                        o.side
                      }
                    >
                      <span>{s.log[i] ? <Check /> : i + 1}</span>
                      <div>
                        {o.role}
                        {s.ownerOf(i) && <small>{s.ownerOf(i)}</small>}
                        <small>{clock(o.duration)}</small>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {!!s.log.length && (
                <section className="panel">
                  <h3>Round log</h3>
                  <Log log={s.log} local={false} />
                </section>
              )}
            </div>

            <aside className="panel roomSidebar">
              {/* Role & Seat Summary */}
              {lobby && !s.isAudience && (
                <div className="controlSection">
                  <div className="row spread">
                    <h3>
                      {s.isJudge ? (
                        <>
                          <Gavel size={16} /> Judge chair
                        </>
                      ) : s.isAdminInRoom ? (
                        <>
                          <ShieldCheck size={16} /> Admin moderator
                        </>
                      ) : (
                        <>
                          <Users size={16} /> Your seats ({s.mySlots.length})
                        </>
                      )}
                    </h3>
                  </div>

                  {!s.isJudge && s.mySlots.length > 0 && (
                    <div className="mySeatsList">
                      {s.mySlots.map((slotIdx) => (
                        <div key={slotIdx} className="row spread line">
                          <span>{s.rounds[slotIdx]?.role}</span>
                          <button
                            type="button"
                            className="plain danger"
                            disabled={busy}
                            onClick={() => run(() => s.leaveSeat(slotIdx))}
                          >
                            Release seat
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {!s.isJudge && (
                    <small className="lobbyHint">
                      {s.myTeamInfo
                        ? `You are on ${s.myTeamInfo.name}${c.f === 2 ? ` (${s.myTeamInfo.code})` : ""}. Click any open (+) seat inside ${s.myTeamInfo.name} to swap roles within your team — only the Judge can move you across competing teams.`
                        : c.f === 2
                          ? "Click any open (+) speaker seat in Opening Gov (OG), Closing Gov (CG), Opening Opp (OO), or Closing Opp (CO) to join a team."
                          : "Click any open (+) speaker seat in the chamber to join Government or Opposition."}
                    </small>
                  )}

                  {!s.judgeUid &&
                    !s.forcedSpectator &&
                    (myClubAdmin ||
                      (s.mySlots.length === 0 &&
                        s.myLockedTeam === -1 &&
                        s.myLockedSide === -1)) && (
                      <button
                        type="button"
                        className="greenBtn"
                        disabled={busy}
                        onClick={() => {
                          playSuccess();
                          void run(() => s.claimJudge());
                        }}
                      >
                        <Gavel size={15} />
                        Join as Judge
                      </button>
                    )}

                  {!s.judgeUid &&
                    !myClubAdmin &&
                    (s.mySlots.length > 0 || s.myLockedSide !== -1) && (
                      <small className="lobbyHint">
                        Want to join as Judge instead? Release your speaker
                        seat(s), leave the room, and join as Judge from
                        Sessions.
                      </small>
                    )}

                  {s.isJudge && (
                    <button
                      type="button"
                      className="plain"
                      disabled={busy}
                      onClick={() => run(() => s.leaveJudge())}
                    >
                      Step down from Judge seat
                    </button>
                  )}
                </div>
              )}

              {/* Debate Clock & Flow Controls */}
              <div className="controlSection">
                <h3>
                  <Timer size={16} />
                  {done
                    ? "Round review"
                    : lobby
                      ? "Debate lobby"
                      : phase === "Prep"
                        ? "Prep clock"
                        : phase === "Review"
                          ? "Ballot"
                          : formats[c.f]}
                </h3>

                <small className="lobbyHint">
                  {s.judgeUid
                    ? `Judge in charge: ${s.judgeName}${myClubAdmin && !s.isJudge ? " · Full Admin access active." : ""}`
                    : "No Judge seated yet. The debate lobby, clock, and moderator controls are controlled strictly by the Judge or an Admin Moderator."}
                </small>

                {lobby && s.canControl && (
                  <>
                    {c.f > 0 && (
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={startWithPrep}
                          onChange={(e) => setStartWithPrep(e.target.checked)}
                        />
                        Start with {c.f === 1 ? 30 : 15} min private{" "}
                        {c.f === 2 ? "4-room (OG/OO/CG/CO)" : "2-lobby (Gov/Opp)"}{" "}
                        prep
                      </label>
                    )}
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() =>
                        run(() => s.startDebate(startWithPrep, false))
                      }
                    >
                      <Play fill="currentColor" />
                      {startWithPrep
                        ? `Start ${c.f === 1 ? 30 : 15} min prep`
                        : "Start debate & clock"}
                    </button>
                    {!startWithPrep && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => run(() => s.startDebate(false, true))}
                      >
                        <Gavel size={15} />
                        Open floor first (Judge talks before clock)
                      </button>
                    )}
                  </>
                )}

                {lobby && !s.canControl && (
                  <p className="lobbyHint">
                    Waiting for{" "}
                    {s.judgeUid
                      ? `Judge (${s.judgeName})`
                      : "a Judge or Admin Moderator"}{" "}
                    to start the debate and clock.
                  </p>
                )}

                {phase === "Prep" && (
                  <>
                    <div className="role">
                      <small>
                        {s.prepPaused ? "Prep paused" : "Team preparation"}
                      </small>
                      <h2>{c.f === 1 ? "30 min AP Prep" : "15 min BP Prep"}</h2>
                      <strong>{clock(s.remaining)}</strong>
                    </div>
                    {s.canControl && (
                      <>
                        <div className="judgeQuickBtns">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => run(() => s.togglePrepPause())}
                          >
                            {s.prepPaused ? (
                              <Play size={14} />
                            ) : (
                              <Pause size={14} />
                            )}
                            {s.prepPaused ? "Resume" : "Pause prep"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => run(() => s.extendTime(300))}
                          >
                            <Plus size={14} />
                            +5 min
                          </button>
                        </div>
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() => run(() => s.endPrep())}
                        >
                          <Gavel size={15} />
                          End prep &amp; call chamber
                        </button>
                      </>
                    )}
                  </>
                )}

                {(phase === "Ready" || active) && (
                  <>
                    <div className="role">
                      <small>
                        {s.overtime > 0
                          ? "Overtime · Judge grace period"
                          : "Speech " + (s.i + 1) + " of " + s.rounds.length}
                      </small>
                      <h2>{t.role}</h2>
                      <strong className={s.overtime > 0 ? "overtimeText" : ""}>
                        {s.overtime > 0
                          ? "+" + clock(s.overtime)
                          : active
                            ? clock(s.remaining)
                            : clock(t.duration)}
                      </strong>
                    </div>

                    {active && s.overtime === 0 && (
                      <progress
                        value={t.duration - s.remaining}
                        max={t.duration}
                      />
                    )}

                    {s.canControl && phase === "Ready" && (
                      <>
                        <small className="lobbyHint">
                          Judge can unmute and speak beforehand. Click below
                          when ready to start this speaker’s clock.
                        </small>
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() => run(() => s.beginSpeech())}
                        >
                          <Play />
                          Begin speech (start clock)
                        </button>
                        <button
                          type="button"
                          className="plain"
                          disabled={busy}
                          onClick={() => run(() => s.skipSpeech())}
                        >
                          <SkipForward size={14} />
                          Skip speaker
                        </button>
                      </>
                    )}

                    {active && s.canControl && (
                      <div className="judgeQuickBtns">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => run(() => s.extendTime(15))}
                        >
                          <Plus size={14} />
                          +15s grace
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => run(() => s.extendTime(30))}
                        >
                          <Plus size={14} />
                          +30s grace
                        </button>
                      </div>
                    )}

                    {active && (s.canControl || isMyFloorTurn) && (
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => run(() => s.endSpeech())}
                      >
                        {s.canControl
                          ? "Stop speaker & advance"
                          : "Finish my speech"}
                      </button>
                    )}

                    {s.canControl && active && (
                      <div className="markRow">
                        {[
                          "Strong rebuttal",
                          "Clear mechanism",
                          "Impact weighed",
                        ].map((mark) => (
                          <button
                            className="mark"
                            key={mark}
                            disabled={busy}
                            onClick={() => {
                              playClick();
                              void run(() => s.judgeMark(mark));
                            }}
                          >
                            + {mark}
                          </button>
                        ))}
                      </div>
                    )}

                    {s.canControl && (
                      <button
                        className="plain end"
                        disabled={busy}
                        onClick={() => setModal("End round")}
                      >
                        Finish round early
                      </button>
                    )}
                  </>
                )}

                {/* AP Reply Speaker Selector (1st or 2nd speaker ONLY — Whip cannot deliver Reply) */}
                {c.f === 1 &&
                  !done &&
                  (lobby ||
                    phase === "Prep" ||
                    phase === "Ready" ||
                    phase === "Speaking") &&
                  (s.canControl || mySeatedSide === 0 || mySeatedSide === 1) && (
                    <div className="replyAssignBox">
                      <small className="replyAssignTitle">
                        AP Reply speakers (1st or 2nd speaker only — Whip barred)
                      </small>
                      {(s.canControl || mySeatedSide === 0) && (
                        <label className="replyAssignRow">
                          <span>Gov Reply</span>
                          <select
                            aria-label="Government Reply speaker"
                            disabled={
                              busy ||
                              s.i > 7 ||
                              (s.i === 7 && phase !== "Ready")
                            }
                            value={s.replySpeakers.gov}
                            onChange={(e) =>
                              void run(() =>
                                s.setReplySpeaker(0, Number(e.target.value)),
                              )
                            }
                          >
                            <option value={0}>
                              PM (1st)
                              {s.slotOwner(0) ? ` · ${s.slotOwner(0)!.name}` : ""}
                            </option>
                            <option value={2}>
                              DPM (2nd)
                              {s.slotOwner(2) ? ` · ${s.slotOwner(2)!.name}` : ""}
                            </option>
                          </select>
                        </label>
                      )}
                      {(s.canControl || mySeatedSide === 1) && (
                        <label className="replyAssignRow">
                          <span>Opp Reply</span>
                          <select
                            aria-label="Opposition Reply speaker"
                            disabled={
                              busy ||
                              s.i > 6 ||
                              (s.i === 6 && phase !== "Ready")
                            }
                            value={s.replySpeakers.opp}
                            onChange={(e) =>
                              void run(() =>
                                s.setReplySpeaker(1, Number(e.target.value)),
                              )
                            }
                          >
                            <option value={1}>
                              LO (1st)
                              {s.slotOwner(1) ? ` · ${s.slotOwner(1)!.name}` : ""}
                            </option>
                            <option value={3}>
                              DLO (2nd)
                              {s.slotOwner(3) ? ` · ${s.slotOwner(3)!.name}` : ""}
                            </option>
                          </select>
                        </label>
                      )}
                    </div>
                  )}

                {phase === "Review" && (
                  <>
                    {s.canControl ? (
                      <BallotForm
                        format={c.f}
                        speakers={s.rounds.map((turn, idx) => ({
                          slot: idx,
                          role: turn.role,
                          team: turn.team,
                          name: s.ownerOf(idx) || turn.role,
                        }))}
                        onSave={(b) => run(() => s.decide(b))}
                      />
                    ) : (
                      <p className="lobbyHint">
                        Waiting for the Judge’s official ballot.
                      </p>
                    )}
                  </>
                )}

                {done && (
                  <>
                    {s.ballot && <Scores format={c.f} ballot={s.ballot} />}
                    {s.verdict && <p>{s.verdict}</p>}
                    {s.id && (
                      <a
                        className="sessionLink"
                        href={"/sessions?id=" + s.id}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View public session <ExternalLink />
                      </a>
                    )}
                  </>
                )}
              </div>

              {/* Judge & Admin Room Power Controls */}
              {s.canControl && !done && (
                <div className="controlSection judgeDeck">
                  <h3>
                    <Gavel size={16} />
                    {s.isJudge ? "Judge controls" : "Moderator controls"}
                  </h3>

                  <div className="judgeQuickBtns">
                    <button
                      type="button"
                      className="danger"
                      disabled={busy}
                      onClick={() => run(() => s.forceMuteAll())}
                    >
                      <MicOff size={15} />
                      Force mute everyone
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => run(() => s.toggleMuteLock())}
                    >
                      {s.muteLocked ? (
                        <Unlock size={15} />
                      ) : (
                        <Lock size={15} />
                      )}
                      {s.muteLocked ? "Unlock mics" : "Lock debater mics"}
                    </button>
                  </div>

                  {/* Swap Gov & Opp players */}
                  <div className="swapBox">
                    <div className="row spread">
                      <strong>Swap Gov &amp; Opp players</strong>
                      <button
                        type="button"
                        className="plain"
                        disabled={busy}
                        onClick={() => run(() => s.swapBenches())}
                      >
                        <ArrowLeftRight size={14} />
                        Swap all benches
                      </button>
                    </div>
                    <div className="swapRow">
                      <select
                        aria-label="First seat to swap"
                        value={swapA}
                        onChange={(e) => setSwapA(Number(e.target.value))}
                      >
                        {s.allSlots.map((sl) => (
                          <option key={sl.index} value={sl.index}>
                            {sl.role
                              .replace("Government ", "Gov. ")
                              .replace("Opposition ", "Opp. ")}{" "}
                            ({s.slotOwner(sl.index)?.name || "Open"})
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Second seat to swap"
                        value={swapB}
                        onChange={(e) => setSwapB(Number(e.target.value))}
                      >
                        {s.allSlots.map((sl) => (
                          <option key={sl.index} value={sl.index}>
                            {sl.role
                              .replace("Government ", "Gov. ")
                              .replace("Opposition ", "Opp. ")}{" "}
                            ({s.slotOwner(sl.index)?.name || "Open"})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="greenBtn"
                        disabled={busy || swapA === swapB}
                        onClick={() => run(() => s.swapSlots(swapA, swapB))}
                      >
                        Swap
                      </button>
                    </div>
                  </div>

                  {/* Participants Management (Mute / Spectate / Kick) */}
                  <div className="participantMgmt">
                    <strong>Participants ({uniqueParticipants.length})</strong>
                    {uniqueParticipants.map((p) => {
                      const isSelf = p.uid === s.myUid;
                      const targetIsAdmin = ["admin", "super"].includes(
                        p.club_role,
                      );
                      const canModerate =
                        !isSelf &&
                        (!targetIsAdmin || club?.me?.role === "super");
                      const isForcedSpec = s.spectatorUids.includes(p.uid);
                      const badge =
                        p.uid === s.judgeUid
                          ? "Judge"
                          : targetIsAdmin && p.slots.length === 0
                            ? "Moderator"
                            : p.slots.length > 0
                              ? teamInfoFor(
                                  c.f,
                                  slotTeamIndex(c.f, p.slots[0]),
                                )?.code || (p.slots[0] % 2 === 0 ? "Gov" : "Opp")
                              : p.room_role === "audience" || isForcedSpec
                                ? "Spectator"
                                : "Lobby";
                      return (
                        <div key={p.uid} className="participantRow">
                          <div className="participantInfo">
                            <strong className="row" style={{ gap: 6 }}>
                              {s.isTalking(p.uid) && <span className="speakDot" />}
                              {p.display}
                              {isSelf ? " (you)" : ""}
                            </strong>
                            <small>
                              {badge}
                              {p.online ? "" : " · outside room"}
                              {p.mic ? " · mic on" : ""}
                            </small>
                          </div>
                          {canModerate && (
                            <div className="participantBtns">
                              {p.mic && (
                                <button
                                  type="button"
                                  title="Mute microphone"
                                  disabled={busy}
                                  onClick={() => run(() => s.mutePeer(p.uid))}
                                >
                                  <MicOff size={13} />
                                </button>
                              )}
                              {isForcedSpec ? (
                                <button
                                  type="button"
                                  title="Allow speaker seats"
                                  disabled={busy}
                                  onClick={() => run(() => s.allowSpeak(p.uid))}
                                >
                                  Allow
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  title="Move to audience spectate"
                                  disabled={busy}
                                  onClick={() =>
                                    run(() => s.moveToSpectate(p.uid))
                                  }
                                >
                                  <Eye size={13} />
                                  Spectate
                                </button>
                              )}
                              <button
                                type="button"
                                className="danger"
                                title="Kick from room"
                                disabled={busy}
                                onClick={() => {
                                  if (
                                    confirm(
                                      `Remove ${p.display} from this debate room?`,
                                    )
                                  ) {
                                    void run(() => s.kickParticipant(p.uid));
                                  }
                                }}
                              >
                                <UserX size={13} />
                                Kick
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Close room (Room creator, Judge, Admin, Super Admin) */}
              {s.canClose && (
                <div className="controlSection">
                  <button
                    type="button"
                    className="danger"
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          "Close this debate room for everyone? All participants will be disconnected.",
                        )
                      ) {
                        void run(() => s.closeRoom());
                      }
                    }}
                  >
                    Close debate room
                  </button>
                </div>
              )}
            </aside>
          </div>
        </main>
      )}
      <Foot me={club?.me} />
      {modal && (
        <Popup title={modal} close={close}>
          {modal === "Leave room warning" && (
            <div className="fields">
              <p className="row" style={{ alignItems: "flex-start", gap: 10 }}>
                <AlertTriangle size={20} style={{ flex: "none", color: "#b45309" }} />
                <span>
                  <strong>Are you sure you want to leave the debate room?</strong>{" "}
                  If you leave, you will immediately be disconnected from the
                  live chamber.{" "}
                  {!["admin", "super"].includes(club?.me?.role || "") &&
                  s.ownerUid &&
                  s.ownerUid === s.myUid
                    ? "Because you created this room, you must close it before creating or joining a different debate session."
                    : "You can rejoin this room later or join another debate session anytime."}
                </span>
              </p>
              <div className="row">
                <button className="primary" onClick={close}>
                  Stay in room
                </button>
                <button
                  className="danger"
                  onClick={async () => {
                    close();
                    await s.leaveRoomCleanly();
                    location.assign(leaveTarget);
                  }}
                >
                  Leave room anyway
                </button>
              </div>
            </div>
          )}
          {modal === "End round" && (
            <>
              <p>Move straight to the Judge’s ballot and finish this round?</p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => {
                  close();
                  void run(() => s.finishEarly());
                }}
              >
                Finish early &amp; open ballot
              </button>
            </>
          )}
          {modal === "Motion context" && (
            <>
              <h3>{m.title}</h3>
              <p>{m.info}</p>
              <a href={m.url} target="_blank" rel="noreferrer">
                Original info slide <ExternalLink />
              </a>
            </>
          )}
          {modal === "Audio & video" && (
            <>
              <p>
                Everyone in the session can unmute and speak (unless muted by
                the Judge). Camera video is restricted to the active speaker on
                the floor (and the Judge) during speeches.
              </p>
              <div className="row">
                {s.canSendMedia && (
                  <>
                    {localMedia("mic")}
                    {localMedia("cam")}
                  </>
                )}
                <button
                  onClick={() => {
                    if (sound) silence();
                    else
                      run(async () => {
                        setSound(true);
                        try {
                          await say("The floor is yours.");
                        } finally {
                          setSound(false);
                        }
                      });
                  }}
                >
                  {sound ? <Pause /> : <Headphones />}
                  {sound ? "Stop preview" : "Check speaker"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAudioUnlockSeq((n) => n + 1);
                    setAudioBlocked(false);
                    s.reconnectAudio();
                  }}
                >
                  <RefreshCw size={15} />
                  Reconnect audio
                </button>
              </div>
              <p>
                {(s.local?.getAudioTracks()[0]?.label || "Microphone off") +
                  " · " +
                  (s.local?.getVideoTracks()[0]?.label || "Camera off")}
                {s.meshStats.total > 0
                  ? ` · Audio links connected: ${s.meshStats.connected}/${s.meshStats.total}${s.meshStats.detail ? " (" + s.meshStats.detail + ")" : ""}`
                  : " · Waiting for another debater to join"}
              </p>
            </>
          )}
          {modal === "Round analysis" && record && (
            <RoundAnalysis
              key={record.id}
              round={record}
              cloud={s.cloud}
              allowMic={false}
            />
          )}
          {modal === "Format guide" && (
            <div className="handbookModal">
              <div className="toggle handbookTabs" role="tablist">
                {(
                  [
                    ["formats", "Formats & Timing"],
                    ["roles", "Speaker Roles"],
                    ["glossary", "Glossary & Cases"],
                    ["checklist", "Checklist & Pitfalls"],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={guideTab === k}
                    className={guideTab === k ? "on" : ""}
                    onClick={() => setGuideTab(k)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {guideTab === "formats" && (
                <div className="fields">
                  <Select
                    label="Rules for"
                    icon={<BookOpen />}
                    value={formats[rules]}
                    options={formats}
                    on={(v) => setRules(formats.indexOf(v))}
                  />
                  <p>{tips[rules]}</p>
                  {order(rules, c.seconds).map((o, i) => (
                    <div className="row spread line" key={i}>
                      <span>
                        {i + 1}. <strong>{o.role}</strong>{" "}
                        <small>({o.team})</small>
                      </span>
                      <small>{clock(o.duration)}</small>
                    </div>
                  ))}
                  {rules ? (
                    <p>
                      {rules === 2
                        ? "BP has 4 separate competing teams (OG, OO, CG, CO · 2 speakers each, 8×7 min speeches, no replies). During 15-min prep, all 4 teams enter isolated private rooms. POIs open 1:00–6:00 between opposite benches only (never same bench). Judges rank all 4 teams 1st–4th independently."
                        : "AP has 2 teams (Gov & Opp · 3 speakers each, 6×7 min + 2×4 min replies). During 30-min prep, both teams enter isolated private lobbies. Reply must be given by 1st or 2nd speaker (never Whip) with zero POIs. POIs open 1:00–6:00 during substantive speeches."}
                    </p>
                  ) : (
                    <p>
                      IUBDC’s two-person exercise uses equal speech times, no
                      points of information, and no preparation clock.
                    </p>
                  )}
                  <h3 style={{ marginTop: 8 }}>AP vs. BP Side-by-Side</h3>
                  <div className="handbookTable">
                    {AP_BP_COMPARISON.map(([feat, apVal, bpVal]) => (
                      <div key={feat} className="handbookRow">
                        <strong>{feat}</strong>
                        <span>
                          <em>AP:</em> {apVal}
                        </span>
                        <span>
                          <em>BP:</em> {bpVal}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {guideTab === "roles" && (
                <div className="fields">
                  <div className="toggle">
                    <button
                      type="button"
                      className={rules !== 2 ? "on" : ""}
                      onClick={() => setRules(1)}
                    >
                      Asian Parliamentary (8 speeches)
                    </button>
                    <button
                      type="button"
                      className={rules === 2 ? "on" : ""}
                      onClick={() => setRules(2)}
                    >
                      British Parliamentary (8 speeches)
                    </button>
                  </div>
                  {(rules === 2 ? ALL_ROLE_GUIDES.bp : ALL_ROLE_GUIDES.ap).map(
                    (rg, idx) => (
                      <details
                        key={rg.role}
                        className="handbookRoleItem"
                        open={idx === 0 || (rules === 2 && idx === 4)}
                      >
                        <summary>
                          <strong>
                            {idx + 1}. {rg.role}
                          </strong>{" "}
                          <small>· {rg.team}</small>
                        </summary>
                        <p>{rg.summary}</p>
                        <ul>
                          {rg.duties.map((d, j) => (
                            <li key={j}>{d}</li>
                          ))}
                        </ul>
                        <small className="roleCoachAvoid">
                          Avoid: {rg.avoid}
                        </small>
                      </details>
                    ),
                  )}
                </div>
              )}

              {guideTab === "glossary" && (
                <div className="fields">
                  <div className="handbookBox">
                    <strong>Building an Effective Argument</strong>
                    <p>
                      <strong>Claim</strong> →{" "}
                      <strong>Reasoning / Mechanism</strong> →{" "}
                      <strong>Illustration / Evidence</strong> →{" "}
                      <strong>Impact</strong>
                    </p>
                    <small>
                      Common motions: <strong>THW</strong> (Policy / Model),{" "}
                      <strong>THBT</strong> (Principle / Value),{" "}
                      <strong>THR</strong> (Retrospective counterfactual).
                    </small>
                  </div>
                  <div className="handbookGlossary">
                    {DEBATE_GLOSSARY.map(([term, def]) => (
                      <div key={term} className="handbookGlossaryRow">
                        <strong>{term}</strong>
                        <span>{def}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {guideTab === "checklist" && (
                <div className="fields">
                  <strong>Pre-Round Readiness Checklist</strong>
                  <div className="handbookChecklist">
                    {PRE_ROUND_CHECKLIST.map((item, idx) => (
                      <label key={idx} className="checkItem">
                        <input
                          type="checkbox"
                          checked={checkedReady.includes(idx)}
                          onChange={() =>
                            setCheckedReady((prev) =>
                              prev.includes(idx)
                                ? prev.filter((x) => x !== idx)
                                : [...prev, idx],
                            )
                          }
                        />
                        <span>{item}</span>
                      </label>
                    ))}
                  </div>
                  <strong>Common Mistakes to Avoid ({rules === 2 ? "BP" : "AP"})</strong>
                  <ul className="handbookMistakes">
                    {(rules === 2
                      ? COMMON_MISTAKES.bp
                      : COMMON_MISTAKES.ap
                    ).map((mText, i) => (
                      <li key={i}>{mText}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          {s.notice && (
            <p className="feedback" role="status">
              {s.notice}
            </p>
          )}
        </Popup>
      )}
      {s.notice && !modal && (
        <div className="toast" role="status">
          {s.notice}
        </div>
      )}
    </>
  );
}
