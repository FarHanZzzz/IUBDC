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
import { api, silence } from "./media";
import { chosen } from "./debate";
import { getSaved, toggleSaved } from "./library";
import { useEffect, useReducer, useState, useRef, type ReactNode } from "react";
import {
  AudioLines,
  Maximize2,
  Minimize2,
  Mic,
  MicOff,
  Video,
  VideoOff,
  BookOpen,
  History,
  LibraryBig,
  Shuffle,
  Bookmark,
  ChevronDown,
  Settings2,
  Play,
  Users,
  UserPlus,
  Timer,
  Scale,
  ScrollText,
  X,
  Check,
  Landmark,
  Volume2,
  Copy,
  Search,
  Trash2,
  Clock3,
  ExternalLink,
  Headphones,
  UserRound,
  Hand,
  PanelTop,
  Info,
  Pause,
  Download,
  Shield,
  Flag,
  Gavel,
  Radio,
  ChevronRight,
} from "lucide-react";
import {
  formats,
  motions,
  clock,
  order,
  tips,
  sides,
  type Round,
  type Speech,
} from "./debate";
import { Studio } from "./studio";
import { RoundAnalysis } from "./RoundAnalysis";
import { storage, say, type Seat } from "./media";
function Film({
  stream,
  show,
  muted = false,
}: {
  stream?: MediaStream;
  show: boolean;
  muted?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current!;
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
function Clip({ id }: { id: string }) {
  const [url, set] = useState("");
  useEffect(() => {
    let url = "";
    let alive = true;
    storage(id).then((blob) => {
      if (blob && alive) {
        url = URL.createObjectURL(blob);
        set(url);
      }
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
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
      {log.map((s, i) => (
        <div className="entry" key={i}>
          <div className="row">
            <strong>
              {s.role}
              {s.speaker && " · " + s.speaker}
            </strong>
            <small>{clock(s.seconds)}</small>
          </div>
          {local && s.clip && <Clip id={s.clip} />}
          {s.text && <p>{s.text}</p>}
          {s.feedback && <p className="feedback">{s.feedback}</p>}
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
          {options.map((s) => (
            <option key={s}>{s}</option>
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
  const [seat, setSeat] = useState<Seat>("opponent");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [only, setOnly] = useState(false);
  const [rules, setRules] = useState(0);
  const [record, setRecord] = useState<Round>();
  const [wide, setWide] = useState(false);
  const [prep, setPrep] = useState(false);

  const [sound, setSound] = useState(false);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (view === "" && location.hash.match(/^#(opponent|judge)-/)) {
      location.replace("/room" + location.hash);
      return;
    }
    const qs = new URLSearchParams(location.search);
    const hasWatch = !!(qs.get("watch") || qs.get("member"));
    const room = JSON.parse(sessionStorage.getItem("room") || "null");
    if (view === "room" && !location.hash && !hasWatch && !room) {
      location.replace("/setup");
      return;
    }
    if (view === "room" && room && !location.hash && !hasWatch) {
      const { name, prep, ...settings } = room;
      s.c = { ...s.c, ...settings };
      setPrep(!!prep);
    }
    updateSaved(getSaved());
    let alive = true;
    s.init().then(() => {
      if (!alive) return;
      if (view === "room" && s.host && room?.name) s.name = room.name;
      loaded(true);
      if (view === "room" && s.host) {
        if (s.c.fixture) {
          s.invite("opponent")
            .then(() =>
              api("club", {
                action: "link",
                fixture: s.c.fixture,
                link: new URL(s.urls.opponent!).hash,
              }),
            )
            .then(() => s.tell("Opponent link ready in the tournament draw."))
            .catch(() => s.tell("Share the opponent link manually."))
            .finally(() => void s.ensureRoom());
        } else {
          void s.ensureRoom();
        }
      }
    });
    api("club", { action: "read", directory: view === "profile" })
      .then((d) => {
        if (!alive) return;
        setClub(d);
        if (d.me) s.myUid = d.me.uid;
        if (d.me && !(s.host && view === "room")) s.name = d.me.display;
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
  const { c, phase, current: t, host, active } = s;
  const m = chosen(c),
    lobby = phase === "Lobby",
    done = phase === "Complete",
    live = !lobby && !done,
    config = lobby && host;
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
  const invite = (role: Seat = "opponent") => {
    setSeat(role);
    setModal("Invite people");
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
    const audio = kind === "mic",
      on = s[kind];
    const label = audio
      ? on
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
        onClick={audio ? mic : camera}
      >
        {audio ? on ? <Mic /> : <MicOff /> : on ? <Video /> : <VideoOff />}
      </button>
    );
  };
  const setupBlocked =
    c.opponent === "Live opponent" && !s.opponentOnline
      ? "opponent"
      : c.judge === "Human judge" && !s.judgeOnline
        ? "judge"
        : null;
  const card = (side: number) => {
    const owner = c.side === side;
    const mine = s.solo && host && active ? side === t.side : s.mine === side;
    const bot =
      (!owner && s.bot) ||
      (t.side === side &&
        s.robotTurn &&
        (active || phase === "Preparing" || phase === "Ready"));
    const person = mine ? s.user : owner ? s.owner : s.peer;
    const connected = owner || s.opponentOnline;
    const show =
      !bot &&
      person.cam &&
      (s.solo ? side === (active ? t.side : c.side) : connected);
    const stream = mine
      ? s.local
      : host
        ? s.links.opponent?.incoming
        : s.audience
          ? owner
            ? s.watchLink?.incoming
            : s.watchLink?.relay
          : owner
            ? s.guestLink?.incoming
            : s.guestLink?.relay;
    const name = bot
      ? c.opponent === "AI opponent"
        ? "AI speaker"
        : "Practice partner"
      : t.side === side && (active || phase === "Ready") && s.ownerOf(s.i)
        ? s.ownerOf(s.i)
        : s.solo && active
          ? sides[side]
          : mine
            ? s.name === "You"
              ? "You"
              : s.name + " (you)"
            : !owner && s.solo
              ? "Shared mic"
              : connected
                ? person.name === "You"
                  ? owner
                    ? "Host"
                    : "Guest"
                  : person.name
                : "Open seat";
    const speaking = active && (t.side === side || s.poi === "accepted");
    return (
      <article
        key={side}
        className={"person p" + side + (speaking ? " speaking" : "")}
      >
        <div className="portrait">
          <img alt="" src="/speakers.webp" />
        </div>
        <Film stream={stream} show={show} muted={mine} />
        <div className="shade" />
        <div className="badge">
          {side ? <Flag /> : <Landmark />}
          {sides[side]}
        </div>
        <div className="foot">
          <strong>{name}</strong>
          {speaking ? (
            <div className="wave">
              {[1, 2, 3, 4, 5].map((i) => (
                <i key={i} />
              ))}
            </div>
          ) : bot ? (
            <AudioLines />
          ) : person.mic && connected ? (
            <Mic />
          ) : (
            <MicOff />
          )}
        </div>
      </article>
    );
  };
  const start = () => {
    if (setupBlocked) {
      invite(setupBlocked);
      return;
    }
    setModal("Before you start");
  };
  const guest = s.seat === "judge";
  const spectator = s.audience;
  const memberSeat = s.memberSeat;
  const canAdmin = ["admin", "super"].includes(club?.me?.role || "");
  const remote = !host && !s.joined;
  const judgeStream = guest
    ? s.local
    : host
      ? s.links.judge?.incoming
      : spectator || memberSeat
        ? s.watchLink?.judgeVideo
        : s.guestLink?.judgeVideo;
  const judgeCamOn =
    (guest && s.cam) ||
    (c.judge === "Human judge" && s.judgeOnline && s.chair.cam);
  const judgeLabel = guest
    ? s.name === "You"
      ? "Judge (you)"
      : s.name + " (Judge)"
    : c.judge === "Human judge"
      ? s.judgeOnline
        ? s.chair.name && s.chair.name !== "You" && s.chair.name !== "Judge"
          ? "Judge · " + s.chair.name
          : "Judge seated"
        : "Judge invited"
      : c.judge === "AI judge"
        ? "Rowan · AI judge"
        : "Self-review";
  const judgeView = (
    <div className={"judgeSeat" + (judgeCamOn ? " hasVideo" : "")}>
      {judgeCamOn && <Film stream={judgeStream} show={judgeCamOn} muted />}
      <div className="judgeTag">
        <Gavel />
        <span>{judgeLabel}</span>
      </div>
    </div>
  );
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
      ) : (
        <main className={"wrap roomView" + (wide ? " theater" : "")}>
          <div className="row spread title">
            <div className="row">
              <h1>Debate room</h1>
              <span className={"status " + (live ? "live" : "")}>
                <i />
                {spectator
                  ? "Audience · " + (active ? "Live" : phase)
                  : memberSeat
                    ? (s.enrolledSide === 1 ? "Opposition · " : "Government · ") +
                      (active ? "Live" : phase)
                    : remote
                      ? "Invite"
                      : active
                        ? "Live"
                        : phase}
              </span>
            </div>
            <div className="row titleButtons">
              <button
                aria-label={wide ? "Exit focus mode" : "Focus mode"}
                title={wide ? "Exit focus mode" : "Focus mode"}
                onClick={() => setWide(!wide)}
              >
                {wide ? <Minimize2 /> : <Maximize2 />}
              </button>
              {host ? (
                lobby && (
                  <button className="invite" onClick={() => invite()}>
                    <UserPlus />
                    Invite people
                  </button>
                )
              ) : (
                <button
                  onClick={() =>
                    location.assign(
                      location.origin +
                        (spectator || memberSeat ? "/sessions" : "/?leave"),
                    )
                  }
                >
                  Leave room
                </button>
              )}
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
              {config && !c.fixture && (
                <a
                  className="glass"
                  href="/setup?mode=edit"
                  onClick={() =>
                    sessionStorage.setItem(
                      "room",
                      JSON.stringify({ ...s.c, name: s.name, prep }),
                    )
                  }
                >
                  Edit setup
                </a>
              )}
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
                  {s.timerOnly ? (
                    <small>Timer only</small>
                  ) : (
                    <>
                      {!spectator && !memberSeat && !s.timerOnly && (
                        <>
                          {!guest && localMedia("mic")}
                          {localMedia("cam")}
                          <span className="bar" />
                        </>
                      )}
                      <button
                        className="plain"
                        onClick={() => setModal("Audio & video")}
                      >
                        <Settings2 />
                        Devices
                      </button>
                    </>
                  )}
                </div>
                <div className="row time">
                  <Timer />
                  {live &&
                  phase !== "Ready" &&
                  phase !== "Preparing" &&
                  phase !== "Review"
                    ? clock(s.remaining)
                    : clock(t.duration)}
                  <small>{active ? "left" : live ? "" : "per speech"}</small>
                </div>
              </div>
              {s.spoken && <p className="entry">{s.spoken}</p>}
              {c.judge === "AI judge" && (
                <div className="chair row">
                  <svg viewBox="0 0 64 64" aria-label="AI judge avatar">
                    <circle cx="32" cy="32" r="32" fill="#cee4d7" />
                    <path fill="#222f32" d="M5 61Q10 43 32 43T59 61" />
                    <path fill="#fff" d="M22 43h20L32 60Z" />
                    <rect
                      x="15"
                      y="9"
                      width="34"
                      height="39"
                      rx="16"
                      fill="#995b39"
                    />
                    <path
                      fill="#202825"
                      d="M14 27Q7 5 32 5T50 27L43 16Q33 23 19 19Z"
                    />
                    <g stroke="#262527" fill="none" strokeWidth="2">
                      <circle cx="24" cy="29" r="6" />
                      <circle cx="40" cy="29" r="6" />
                      <path d="M30 29h4M28 39q4 3 8 0" />
                    </g>
                  </svg>
                  <div>
                    <strong>Rowan · AI judge</strong>
                    <small>
                      {phase === "Preparing"
                        ? "Reviewing speech…"
                        : done
                          ? "Decision ready"
                          : "Feedback after each speech"}
                    </small>
                  </div>
                </div>
              )}
              {s.reaction && (
                <div className="reaction" key={s.reaction + s.points.join()}>
                  <Gavel />
                  {s.reaction}
                  <button
                    className="icon"
                    aria-label="Read feedback"
                    disabled={active || phase === "Preparing"}
                    onClick={() => run(() => say(s.reaction, true))}
                  >
                    <Volume2 />
                  </button>
                </div>
              )}
              {c.judge === "Human judge" && live && (
                <div className="row spread marks">
                  Judge highlights{" "}
                  <strong>
                    {s.points[0]} Gov · {s.points[1]} Opp
                  </strong>
                </div>
              )}
              {active && t.poi && !s.bot && (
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
                      {(s.mine === t.side || s.solo) && (
                        <>
                          <button onClick={() => s.point("accept", t.side)}>
                            Accept
                          </button>
                          <button onClick={() => s.point("decline", t.side)}>
                            Decline
                          </button>
                        </>
                      )}
                    </>
                  ) : !guest && !spectator && (s.mine !== t.side || s.solo) ? (
                    <button onClick={() => s.point("offer", 1 - t.side)}>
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
                  <Log log={s.log} local={host} />
                </section>
              )}
            </div>
            <aside className="panel">
              {(spectator || memberSeat) && !done ? (
                <>
                  <h3>
                    <Users />
                    {memberSeat
                      ? "Enrolled · " + sides[s.enrolledSide]
                      : "Spectating as audience"}
                  </h3>
                  <p>
                    {formats[c.f]} · {c.judge}
                  </p>
                  {memberSeat && s.rounds[s.enrolledSlot] && (
                    <div className="line row spread">
                      Your role{" "}
                      <strong>{s.rounds[s.enrolledSlot].role}</strong>
                    </div>
                  )}
                  <div className="line row spread">
                    {sides[c.side]} (Host) <strong>{s.owner.name}</strong>
                  </div>
                  <div className="line row spread">
                    {sides[1 - c.side]}{" "}
                    <strong>
                      {s.opponentOnline
                        ? s.peer.name
                        : s.bot
                          ? c.opponent
                          : s.solo
                            ? "Shared mic"
                            : "Open seat"}
                    </strong>
                  </div>
                  <p className="lobbyHint">
                    {memberSeat && lobby
                      ? "Select an open (+) spot on your side in the chamber to change your speaker role before the host starts."
                      : lobby
                        ? "Waiting for the host to start the debate."
                        : phase === "Review"
                          ? "Round finished. Waiting for the judge’s ballot."
                          : "Live debate in progress. Audio, timer, and transcripts update automatically."}
                  </p>
                </>
              ) : remote ? (
                <>
                  <h3>Join as {s.seat}</h3>
                  <p>
                    This is a public session. Names, speech recordings,
                    transcripts, illustrated chamber screenshots and results are
                    published. AI may process speech on the host’s computer or
                    through Vercel AI Gateway. Join only if you agree.
                  </p>
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => run(() => s.join())}
                  >
                    Join room
                  </button>
                </>
              ) : config ? (
                <>
                  <h3>
                    <Landmark />
                    Ready room
                  </h3>
                  <div className="line row spread">
                    Format <strong>{formats[c.f]}</strong>
                  </div>
                  <div className="line row spread">
                    Side <strong>{sides[c.side]}</strong>
                  </div>
                  <div className="line row spread">
                    Opponent{" "}
                    {s.opponentOnline || c.fixture ? (
                      <strong>
                        {s.opponentOnline ? "Connected" : c.opponent}
                      </strong>
                    ) : (
                      <select
                        aria-label="Opponent"
                        value={c.opponent}
                        onChange={(e) => s.switchTo(e.target.value)}
                      >
                        {[
                          "Pass the mic",
                          "Live opponent",
                          "AI opponent",
                          ...(c.opponent === "Practice partner"
                            ? ["Practice partner"]
                            : []),
                        ].map((kind) => (
                          <option
                            key={kind}
                            value={kind}
                            disabled={kind === "AI opponent" && !s.cloud}
                          >
                            {kind}
                            {kind === "AI opponent" && !s.cloud
                              ? " (Coming soon)"
                              : ""}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="line row spread">
                    Judge{" "}
                    {s.judgeOnline || c.fixture ? (
                      <strong>{s.judgeOnline ? "Connected" : c.judge}</strong>
                    ) : (
                      <select
                        aria-label="Judge"
                        value={c.judge}
                        onChange={(e) => s.changeJudge(e.target.value)}
                      >
                        {["Self-review", "Human judge", "AI judge"].map(
                          (kind) => (
                            <option
                              key={kind}
                              value={kind}
                              disabled={kind === "AI judge" && !s.cloud}
                            >
                              {kind}
                              {kind === "AI judge" && !s.cloud
                                ? " (Coming soon)"
                                : ""}
                            </option>
                          ),
                        )}
                      </select>
                    )}
                  </div>
                  <p className="lobbyHint">
                    {setupBlocked
                      ? "Waiting for the " +
                        setupBlocked +
                        ". " +
                        (c.fixture
                          ? ""
                          : "Change the selection above to practise without them.")
                      : "Select a seat in the chamber to assign a speaker."}
                  </p>
                  {s.useAI && !s.cloud ? (
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => run(() => s.connect())}
                    >
                      Connect free AI
                    </button>
                  ) : (
                    <button className="primary" onClick={start}>
                      {setupBlocked ? (
                        <>
                          <UserPlus />
                          Invite {setupBlocked}
                        </>
                      ) : (
                        <>
                          <Play fill="currentColor" />
                          Start debate
                        </>
                      )}
                    </button>
                  )}
                  {setupBlocked === "opponent" && !c.fixture && (
                    <div className="quickSwitch">
                      <button onClick={() => s.switchTo("Pass the mic")}>
                        Share this mic
                      </button>
                      {s.cloud && (
                        <button onClick={() => s.switchTo("AI opponent")}>
                          Use AI opponent
                        </button>
                      )}
                    </div>
                  )}
                  <div className="summary">
                    <Timer />
                    {s.rounds.length} speeches ·{" "}
                    {s.rounds.reduce((n, x) => n + x.duration, 0) / 60} min
                    total
                  </div>
                  {s.roomId && canAdmin && (
                    <button
                      type="button"
                      className="plain"
                      onClick={async () => {
                        await api("roomClose", { id: s.roomId }).catch(() => {});
                        sessionStorage.removeItem("roomId");
                        location.assign("/sessions");
                      }}
                    >
                      Close room
                    </button>
                  )}
                </>
              ) : done ? (
                <>
                  <h3>
                    <Gavel />
                    Round review
                  </h3>
                  {s.ballot && <Scores format={c.f} ballot={s.ballot} />}
                  {host && s.archiveStatus && (
                    <p role="status">{s.archiveStatus}</p>
                  )}
                  {host && s.archiveStatus.includes("failed") && (
                    <button onClick={() => s.publish()}>Retry save</button>
                  )}
                  {host && (
                    <button onClick={() => s.capture(true)}>
                      Save chamber screenshot
                    </button>
                  )}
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
                  {host && !s.ballot && s.log.length === s.rounds.length && (
                    <details>
                      <summary>Score manually</summary>
                      <BallotForm
                        format={c.f}
                        onSave={(b) => {
                          s.phase = "Review";
                          s.decide(b);
                        }}
                      />
                    </details>
                  )}
                  <p>
                    {s.verdict ||
                      "Listen back to each speech. Which claim had the clearest impact? Where did a rebuttal go unanswered?"}
                  </p>
                  {s.verdict &&
                    (s.verdict.startsWith("Decision unavailable") && host ? (
                      <button
                        disabled={busy}
                        onClick={() => run(() => s.review())}
                      >
                        Retry decision
                      </button>
                    ) : (
                      <button onClick={() => run(() => say(s.verdict, true))}>
                        <Volume2 />
                        Read decision
                      </button>
                    ))}
                  {host && s.log.length > 0 && (
                    <button
                      className="primary"
                      onClick={() => {
                        setRecord(
                          s.history.find((r) => r.id === s.id) ?? {
                            id: s.id,
                            c: s.c,
                            date: new Date().toISOString(),
                            log: s.log,
                            verdict: s.verdict,
                          },
                        );
                        setModal("Round analysis");
                      }}
                    >
                      <AudioLines />
                      Review speeches
                    </button>
                  )}
                  {host && (
                    <button
                      className="end"
                      onClick={async () => {
                        if (s.roomId && canAdmin)
                          await api("roomClose", { id: s.roomId }).catch(
                            () => {},
                          );
                        sessionStorage.removeItem("roomId");
                        location.assign("/setup");
                      }}
                    >
                      New debate
                    </button>
                  )}
                </>
              ) : (
                <>
                  <h3>{formats[c.f]}</h3>
                  <p>
                    {guest ? "You are judging" : sides[s.mine]} · {c.judge}
                  </p>
                  {lobby ? (
                    <p>Connected. Waiting for the host to start.</p>
                  ) : phase === "Review" ? (
                    <>
                      <h2>Ballot</h2>
                      {guest ||
                      (host &&
                        (c.judge === "Self-review" || !s.judgeOnline)) ? (
                        <BallotForm format={c.f} onSave={(b) => s.decide(b)} />
                      ) : (
                        <p>Waiting for the judge’s ballot.</p>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="role">
                        <small>
                          {phase === "Prep"
                            ? "Preparation"
                            : "Speech " + (s.i + 1) + " of " + s.rounds.length}
                        </small>
                        <h2>{t.role}</h2>
                        <strong>
                          {phase === "Preparing" ? (
                            <span className="working" role="status">
                              {s.progress || "Preparing…"}
                            </span>
                          ) : active || phase === "Prep" ? (
                            clock(s.remaining)
                          ) : (
                            clock(t.duration)
                          )}
                        </strong>
                      </div>
                      {active && (
                        <progress
                          value={t.duration - s.remaining}
                          max={t.duration}
                        />
                      )}
                      {s.failedAudio && phase === "Ready" && (
                        <button
                          onClick={() => {
                            const a = document.createElement("a");
                            a.href = URL.createObjectURL(s.failedAudio!);
                            a.download =
                              "speech." +
                              (s.failedAudio!.type.includes("mp4")
                                ? "mp4"
                                : "webm");
                            a.click();
                            setTimeout(
                              () => URL.revokeObjectURL(a.href),
                              10000,
                            );
                          }}
                        >
                          Save untranscribed audio
                        </button>
                      )}
                      {host && (phase === "Ready" || phase === "Prep") && (
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() => run(() => s.begin())}
                        >
                          <Play />
                          Begin speech
                        </button>
                      )}
                      {active && (host || s.mine === t.side) && (
                        <button
                          className="primary"
                          onClick={() => run(() => s.finish())}
                        >
                          End speech
                        </button>
                      )}
                      {active && !s.robotTurn && (
                        <p className="summary">
                          <Radio />
                          {s.timerOnly
                            ? "Timer only"
                            : "Recording on host device"}
                        </p>
                      )}
                      {guest &&
                        active &&
                        [
                          "Strong rebuttal",
                          "Clear mechanism",
                          "Impact weighed",
                        ].map((mark) => (
                          <button
                            className="mark"
                            key={mark}
                            onClick={() => s.guestLink?.send({ mark })}
                          >
                            + {mark}
                          </button>
                        ))}
                      <p>{tips[c.f]}</p>
                    </>
                  )}
                  {host && phase !== "Preparing" && phase !== "Review" && (
                    <button
                      className="plain end"
                      onClick={() => setModal("End round")}
                    >
                      End round
                    </button>
                  )}
                </>
              )}
            </aside>
          </div>
        </main>
      )}
      <Foot />
      {modal && (
        <Popup title={modal} close={close}>
          {modal === "Before you start" && (
            <>
              <h3>
                {formats[c.f]} · {sides[c.side]}
              </h3>
              <p>{tips[c.f]}</p>
              {!!c.f && (
                <p>
                  Practice format. Share each side’s device across roles.{" "}
                  {c.f === 2
                    ? "Opening and closing teams compete separately."
                    : ""}
                </p>
              )}
              {c.opponent === "Practice partner" && (
                <p>
                  The practice partner reads prepared, motion-specific lines
                  using a synthetic voice. Select AI opponent for adaptive
                  rebuttals.
                </p>
              )}
              {s.bot && (
                <p>
                  Virtual speeches are short drills. Live POIs are available
                  between human speakers.
                </p>
              )}
              {s.cloud && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={s.useAI}
                    disabled={
                      c.judge === "AI judge" || c.opponent === "AI opponent"
                    }
                    onChange={(e) => s.update({ cloud: e.target.checked })}
                  />
                  Transcribe speeches
                </label>
              )}
              <p>
                Starting enables your mic. Speech audio, names, transcripts,
                results and chamber screenshots will be public. Camera video is
                excluded.{" "}
                {s.useAI
                  ? s.localVoice
                    ? "Speech recognition and AI processing run on this computer. Check the transcript for errors."
                    : "Audio and transcripts are processed through Vercel AI Gateway. AI feedback can miss context."
                  : "No cloud transcription."}{" "}
                Timer-only sessions also publish results and screenshots.
              </p>
              <label className="check">
                <input
                  type="checkbox"
                  checked={s.consent}
                  onChange={(e) => {
                    s.consent = e.target.checked;
                    s.draw();
                  }}
                />
                Everyone agrees to public recording and publication.
              </label>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    s.timerOnly = false;
                    await s.start(prep);
                    close();
                  })
                }
              >
                {busy
                  ? "Connecting…"
                  : prep
                    ? "Start preparation"
                    : "Start first speech"}
              </button>
              {s.solo && !c.fixture && !s.judgeOnline && (
                <button
                  className="timerOption"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      s.timerOnly = true;
                      s.changeJudge("Self-review");
                      s.update({ cloud: false });
                      await s.start(prep);
                      close();
                    })
                  }
                >
                  Timer only · no mic or AI
                </button>
              )}
            </>
          )}
          {modal === "End round" && (
            <>
              <p>Save the completed speeches and stop this round?</p>
              <button
                className="primary"
                onClick={() => {
                  close();
                  if (active) run(() => s.finish(true));
                  else s.complete();
                }}
              >
                Finish early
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
                Use your browser’s site permissions to choose a microphone or
                camera. Your mic only transmits while you have the floor. Your
                camera is shared whenever enabled.
              </p>
              <div className="row">
                {!spectator && !memberSeat && (
                  <>
                    {!guest && localMedia("mic")}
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
                {guest
                  ? s.local?.getVideoTracks()[0]?.label || "Camera off"
                  : (s.local?.getAudioTracks()[0]?.label || "Microphone off") +
                    " · " +
                    (s.local?.getVideoTracks()[0]?.label || "Camera off")}
              </p>
            </>
          )}
          {modal === "Invite people" && (
            <>
              <div className="toggle">
                {(["opponent", "judge"] as Seat[]).map((v) => (
                  <button
                    key={v}
                    className={v === seat ? "on" : ""}
                    onClick={() => setSeat(v)}
                  >
                    {v === "opponent" ? "Opponent" : "Judge"}
                  </button>
                ))}
              </div>
              <p>
                Keep this tab open. A link works once and expires after 10
                minutes. Guests need access to this site. A private deployment
                only admits its owner.
              </p>
              {s.links[seat]?.ready ? (
                <>
                  <p>Connected</p>
                  {lobby && (
                    <button
                      onClick={() => {
                        s.links[seat]?.close();
                        delete s.links[seat];
                        delete s.urls[seat];
                        s.sync();
                      }}
                    >
                      Disconnect {seat}
                    </button>
                  )}
                </>
              ) : (
                <>
                  {s.urls[seat] && (
                    <>
                      <input
                        aria-label="Invitation link"
                        readOnly
                        onFocus={(e) => e.target.select()}
                        value={s.urls[seat]}
                      />
                      <button
                        onClick={() =>
                          run(async () => {
                            await navigator.clipboard.writeText(s.urls[seat]!);
                            s.tell("Invitation copied.");
                          })
                        }
                      >
                        <Copy />
                        Copy link
                      </button>
                    </>
                  )}
                  <button
                    className="primary"
                    disabled={busy || !lobby}
                    onClick={() => run(() => s.invite(seat))}
                  >
                    {busy
                      ? "Creating link…"
                      : s.urls[seat]
                        ? "Replace link"
                        : "Create " + seat + " link"}
                  </button>
                </>
              )}
            </>
          )}
          {modal === "Round analysis" && record && (
            <RoundAnalysis
              key={record.id}
              round={record}
              cloud={s.cloud}
              allowMic={host && !live && !s.opponentOnline && !s.judgeOnline}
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
                  <p>
                    Practice settings include optional {rules === 1 ? 30 : 15}{" "}
                    minute preparation, shared devices per side and a hard stop
                    at time. Highlights are coaching cues. Judges decide the
                    round on the arguments.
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
