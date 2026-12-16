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
import { api, silence, say, storage } from "./media";
import { chosen, formats, clock, order, tips, sides, type Round, type Speech } from "./debate";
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
  Volume2,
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
} from "lucide-react";
import { Studio } from "./studio";
import { RoundAnalysis } from "./RoundAnalysis";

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
    el.srcObject = stream || null;
    if (stream) el.play().catch(() => {});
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

function RemoteAudio({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    el.play().catch(() => {});
  }, [stream]);
  return <audio ref={ref} autoPlay playsInline />;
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

export default function Portal({ view }: { view: string }) {
  const [club, setClub] = useState<Club>();
  const [saved, updateSaved] = useState<string[]>([]);
  const [ready, loaded] = useState(false);
  const [, draw] = useReducer((x) => x + 1, 0);
  const [s] = useState(() => new Studio(draw));
  const [modal, setModal] = useState("");
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState(0);
  const [record, setRecord] = useState<Round>();
  const [wide, setWide] = useState(false);
  const [sound, setSound] = useState(false);
  const [now, setNow] = useState(0);
  const [swapA, setSwapA] = useState(0);
  const [swapB, setSwapB] = useState(1);
  const [startWithPrep, setStartWithPrep] = useState(false);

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

    api("club", { action: "read", directory: view === "profile" })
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
          }, 500)
        : undefined;
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
      s.dispose();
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
      onClick={() => s.bookmark(i)}
    >
      <Bookmark fill={s.saved.includes(i) ? "currentColor" : "none"} />
    </button>
  );

  const mic = () => run(() => s.media("mic"));
  const camera = () => run(() => s.media("cam"));
  const localMedia = (kind: "mic" | "cam") => {
    const audio = kind === "mic";
    const on = s[kind];
    const locked = audio && !s.canUnmute && !on;
    const label = audio
      ? locked
        ? "Microphones locked by Judge"
        : on
          ? "Mute microphone"
          : "Enable microphone"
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
          locked ? (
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
  const card = (side: number) => {
    const sideSlotEntries = Object.entries(s.roster).filter(
      ([k]) => Number(k) % 2 === side,
    );
    const activeTurnOwner =
      t.side === side ? s.slotOwner(s.i) : undefined;
    // Pick the active floor speaker, or an online speaker on that side with cam on, or the first seated speaker on that side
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
    const camOn = isMe ? s.cam : !!peerInfo?.cam;
    const micOn = isMe ? s.mic && s.canUnmute : !!peerInfo?.mic;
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
    return (
      <article
        key={side}
        className={"person p" + side + (speaking ? " speaking" : "")}
      >
        <div className="portrait">
          <img alt="" src="/speakers.webp" />
        </div>
        <Film stream={stream} show={camOn} muted />
        <div className="shade" />
        <div className="badge">
          {side ? <Flag /> : <Landmark />}
          {sides[side]}
        </div>
        <div className="foot">
          <strong>{displayName}</strong>
          {speaking ? (
            <div className="wave">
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

  // Judge seat video + mic indicator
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
  const judgeLabel = s.isJudge
    ? `${s.name} (Judge · you)`
    : s.judgeUid
      ? `Judge · ${s.judgeName}`
      : "Judge seat open";
  const judgeView = (
    <div className={"judgeSeat" + (judgeCamOn ? " hasVideo" : "")}>
      {judgeCamOn && <Film stream={judgeStream} show={judgeCamOn} muted />}
      <div className="judgeTag">
        <Gavel />
        <span>{judgeLabel}</span>
        {judgeMicOn && <Mic size={13} />}
      </div>
    </div>
  );

  // Build deduplicated participant roster (online peers + seated members) for Live Camera Strip & Judge Controls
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
        : s.mesh.getStream(p.peer_id) || s.mesh.getStreamForUid(p.uid, s.peers);
      if (!existing) {
        map.set(p.uid, {
          uid: p.uid,
          display: p.display,
          club_role: p.club_role,
          room_role: p.room_role,
          mic: isMe ? s.mic && s.canUnmute : p.mic,
          cam: isMe ? s.cam : p.cam,
          online: true,
          slots: [],
          stream: peerStream,
        });
      } else {
        existing.mic = existing.mic || (isMe ? s.mic && s.canUnmute : p.mic);
        existing.cam = existing.cam || (isMe ? s.cam : p.cam);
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

  const activeMediaTiles = uniqueParticipants.filter(
    (p) => p.online && p.room_role !== "audience",
  );
  const remoteAudioStreams = s.mesh.allRemoteStreams(s.peerId);
  const currentFloorUid = s.slotOwner(s.i)?.uid;
  const isMyFloorTurn = !!s.myUid && currentFloorUid === s.myUid;
  const myClubAdmin = ["admin", "super"].includes(club?.me?.role || "");
  const myStatusLabel = s.isJudge
    ? "Judge"
    : s.isAdminInRoom
      ? "Moderator"
      : s.isAudience
        ? "Audience"
        : s.mySide === 0
          ? "Government"
          : s.mySide === 1
            ? "Opposition"
            : "Lobby";

  return (
    <>
      <Top view={view} name={s.name} me={club?.me} />
      {view === "" ? (
        <Home />
      ) : !club ? (
        <div className="blank">Checking session…</div>
      ) : !club.me ? (
        <>
          <section className="intro">
            <div className="wrap">
              <h1>My profile</h1>
              <p>Sign in as a debater to continue</p>
            </div>
          </section>
          <main className="wrap community">
            <Account />
          </main>
        </>
      ) : view === "sessions" ? (
        <Sessions club={club} />
      ) : view === "motions" ? (
        <Library club={club} />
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
          {/* Hidden audio players for every connected remote peer */}
          <div style={{ display: "none" }} aria-hidden="true">
            {remoteAudioStreams.map(({ peerId, stream }) => (
              <RemoteAudio key={peerId} stream={stream} />
            ))}
          </div>

          <div className="row spread title">
            <div className="row">
              <h1>Debate room</h1>
              <span className={"status " + (live ? "live" : "")}>
                <i />
                {myStatusLabel} · {active ? "Live" : phase}
              </span>
              {s.muteLocked && (
                <span className="status">
                  <Lock size={12} /> Mics locked
                </span>
              )}
            </div>
            <div className="row titleButtons">
              <button
                aria-label={wide ? "Exit focus mode" : "Focus mode"}
                title={wide ? "Exit focus mode" : "Focus mode"}
                onClick={() => setWide(!wide)}
              >
                {wide ? <Minimize2 /> : <Maximize2 />}
              </button>
              <button
                onClick={() => {
                  s.dispose();
                  location.assign("/sessions");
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
            </div>
            <h2>{m.title}</h2>
            <div className="row source">
              <a href={m.url} target="_blank" rel="noreferrer">
                {m.event}
                <ExternalLink />
              </a>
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
              <Chamber s={s} card={card} judge={judgeView} />

              <div className="tools row spread">
                <div className="row media">
                  {s.canSendMedia ? (
                    <>
                      {localMedia("mic")}
                      {localMedia("cam")}
                      <span className="bar" />
                    </>
                  ) : (
                    <small>Audience spectate mode (mic &amp; camera off)</small>
                  )}
                  <button
                    className="plain"
                    onClick={() => setModal("Audio & video")}
                  >
                    <Settings2 />
                    Devices
                  </button>
                </div>
                <div className="row time">
                  <Timer />
                  {live && phase !== "Ready" && phase !== "Review"
                    ? clock(s.remaining)
                    : clock(t.duration)}
                  <small>{active ? "left" : live ? "" : "per speech"}</small>
                </div>
              </div>

              {/* Multi-participant Live Camera & Mic Tiles */}
              {activeMediaTiles.length > 0 && (
                <section className="panel liveTilesPanel">
                  <div className="row spread">
                    <h3>
                      <Users size={16} />
                      Live chamber cameras ({activeMediaTiles.length} active)
                    </h3>
                    <small>
                      {s.peers.length} total in room · click mic/camera above
                      anytime
                    </small>
                  </div>
                  <div className="liveTilesGrid">
                    {activeMediaTiles.map((p) => {
                      const isMe = p.uid === s.myUid;
                      const roleTag =
                        p.uid === s.judgeUid
                          ? "Judge"
                          : ["admin", "super"].includes(p.club_role) &&
                              p.slots.length === 0
                            ? "Moderator"
                            : p.slots.length > 0
                              ? (p.slots[0] % 2 === 0 ? "Gov" : "Opp") +
                                " · " +
                                p.slots
                                  .map((idx) =>
                                    (s.rounds[idx]?.role || "")
                                      .replace("Government ", "Gov. ")
                                      .replace("Opposition ", "Opp. "),
                                  )
                                  .join(", ")
                              : "Lobby";
                      return (
                        <div
                          key={p.uid}
                          className={
                            "liveTile" +
                            (p.cam ? " hasCam" : "") +
                            (p.mic ? " micLive" : "")
                          }
                        >
                          {p.cam && p.stream ? (
                            <Film stream={p.stream} show muted />
                          ) : (
                            <div className="liveTileBlank">
                              <span>
                                {(p.display || "?").slice(0, 1).toUpperCase()}
                              </span>
                            </div>
                          )}
                          <div className="liveTileFoot">
                            <div>
                              <strong>
                                {p.display}
                                {isMe ? " (you)" : ""}
                              </strong>
                              <small>{roleTag}</small>
                            </div>
                            <span className="liveTileMic">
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
                    {s.points[0]} Gov · {s.points[1]} Opp
                  </strong>
                </div>
              )}

              {active && t.poi && (
                <div className="poi row">
                  {s.poi === "accepted" ? (
                    "Point of information · " +
                    Math.max(0, Math.ceil((s.until - now) / 1000)) +
                    "s"
                  ) : !s.window ? (
                    "Protected time"
                  ) : s.poi === "offered" ? (
                    <>
                      {"POI offered"}
                      {(s.mySide === t.side || s.canControl) && (
                        <>
                          <button
                            onClick={() => run(() => s.point("accept"))}
                          >
                            Accept
                          </button>
                          <button
                            onClick={() => run(() => s.point("decline"))}
                          >
                            Decline
                          </button>
                        </>
                      )}
                    </>
                  ) : !s.isJudge &&
                    !s.isAudience &&
                    s.mySide !== -1 &&
                    s.mySide !== t.side ? (
                    <button onClick={() => run(() => s.point("offer"))}>
                      <Hand />
                      Offer POI
                    </button>
                  ) : (
                    "Open to points of information"
                  )}
                </div>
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
                          <Users size={16} /> Your seats ({s.mySlots.length}/2)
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
                            Leave seat
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {!s.isJudge && s.mySlots.length < 2 && (
                    <small className="lobbyHint">
                      Click any open (+) speaker position in the chamber to
                      claim up to 2 positions on your side.
                    </small>
                  )}

                  {!s.judgeUid && !s.forcedSpectator && (
                    <button
                      type="button"
                      className="greenBtn"
                      disabled={busy}
                      onClick={() => run(() => s.claimJudge())}
                    >
                      <Gavel size={15} />
                      Join as Judge
                    </button>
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
                      : phase === "Review"
                        ? "Ballot"
                        : formats[c.f]}
                </h3>

                <small className="lobbyHint">
                  {s.judgeUid
                    ? `Judge in charge: ${s.judgeName}${myClubAdmin && !s.isJudge ? " · You have full Admin access alongside the Judge." : ""}`
                    : "No Judge seated yet. Any debater or admin can click Join as Judge — once seated, the Judge controls the room."}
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
                        Start with {c.f === 1 ? 30 : 15} min prep timer
                      </label>
                    )}
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => run(() => s.startDebate(startWithPrep))}
                    >
                      <Play fill="currentColor" />
                      Start debate session
                    </button>
                  </>
                )}

                {lobby && !s.canControl && (
                  <p className="lobbyHint">
                    Waiting for {s.judgeUid ? `Judge (${s.judgeName})` : "the Judge or Host"} to
                    start the debate clock.
                  </p>
                )}

                {(phase === "Prep" || phase === "Ready" || active) && (
                  <>
                    <div className="role">
                      <small>
                        {phase === "Prep"
                          ? "Preparation time"
                          : "Speech " + (s.i + 1) + " of " + s.rounds.length}
                      </small>
                      <h2>{t.role}</h2>
                      <strong>
                        {active || phase === "Prep"
                          ? clock(s.remaining)
                          : clock(t.duration)}
                      </strong>
                    </div>

                    {active && (
                      <progress
                        value={t.duration - s.remaining}
                        max={t.duration}
                      />
                    )}

                    {s.canControl && (phase === "Ready" || phase === "Prep") && (
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => run(() => s.beginSpeech())}
                      >
                        <Play />
                        Begin speech
                      </button>
                    )}

                    {active && (s.canControl || isMyFloorTurn) && (
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => run(() => s.endSpeech())}
                      >
                        End speech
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
                            onClick={() => run(() => s.judgeMark(mark))}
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

                {phase === "Review" && (
                  <>
                    {s.canControl ? (
                      <BallotForm
                        format={c.f}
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
                      {s.muteLocked ? <Unlock size={15} /> : <Lock size={15} />}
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
                            {sl.role.replace("Government ", "Gov. ").replace("Opposition ", "Opp. ")} (
                            {s.slotOwner(sl.index)?.name || "Open"})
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
                            {sl.role.replace("Government ", "Gov. ").replace("Opposition ", "Opp. ")} (
                            {s.slotOwner(sl.index)?.name || "Open"})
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
                    <strong>
                      Participants ({uniqueParticipants.length})
                    </strong>
                    {uniqueParticipants.map((p) => {
                      const isSelf = p.uid === s.myUid;
                      const targetIsAdmin = ["admin", "super"].includes(
                        p.club_role,
                      );
                      const canModerate =
                        !isSelf && (!targetIsAdmin || club?.me?.role === "super");
                      const isForcedSpec = s.spectatorUids.includes(p.uid);
                      const badge =
                        p.uid === s.judgeUid
                          ? "Judge"
                          : targetIsAdmin && p.slots.length === 0
                            ? "Moderator"
                            : p.slots.length > 0
                              ? p.slots[0] % 2 === 0
                                ? "Gov"
                                : "Opp"
                              : p.room_role === "audience" || isForcedSpec
                                ? "Spectator"
                                : "Lobby";
                      return (
                        <div key={p.uid} className="participantRow">
                          <div className="participantInfo">
                            <strong>
                              {p.display}
                              {isSelf ? " (you)" : ""}
                            </strong>
                            <small>
                              {badge}
                              {p.online ? "" : " · offline"}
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
                                  onClick={() =>
                                    run(() => s.mutePeer(p.uid))
                                  }
                                >
                                  <MicOff size={13} />
                                </button>
                              )}
                              {isForcedSpec ? (
                                <button
                                  type="button"
                                  title="Allow speaker seats"
                                  disabled={busy}
                                  onClick={() =>
                                    run(() => s.allowSpeak(p.uid))
                                  }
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

              {/* Close room (Judge, Admin, Super Admin only) */}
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
      <Foot />
      {modal && (
        <Popup title={modal} close={close}>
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
                Every seated debater, the Judge, and Admins can turn on their
                microphone and camera freely during the session. The Judge can
                force mute everyone at any time.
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
              </div>
              <p>
                {(s.local?.getAudioTracks()[0]?.label || "Microphone off") +
                  " · " +
                  (s.local?.getVideoTracks()[0]?.label || "Camera off")}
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
            <>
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
                  {i + 1}. {o.role}
                  <small>{clock(o.duration)}</small>
                </div>
              ))}
              {rules ? (
                <>
                  <p>
                    Offer a point of information after minute one and before
                    minute six. The speaker may decline or allow up to 15
                    seconds. The clock continues. No POIs during replies.
                  </p>
                  <a
                    href={
                      rules === 1
                        ? "https://cimsa.fk.ugm.ac.id/medebate/asian-parliamentary-debate/"
                        : "https://www.worlddebating.org/wudc-manual"
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    Read{" "}
                    {rules === 1 ? "CIMSA UGM’s AP guide" : "the WUDC manual"}{" "}
                    <ExternalLink />
                  </a>
                </>
              ) : (
                <p>
                  IUBDC’s two-person exercise uses equal speech times, no points
                  of information and no preparation clock.
                </p>
              )}
            </>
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
