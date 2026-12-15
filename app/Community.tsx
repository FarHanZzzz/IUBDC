"use client";
import { useState, useEffect } from "react";
import {
  Landmark,
  UserRound,
  Search,
  Trophy,
  Clock3,
  ArrowRight,
  RefreshCw,
  Trash2,
  Users,
  ShieldCheck,
} from "lucide-react";
import type { Club } from "./Club";
import { clock, formats, type Speech } from "./debate";
import { request } from "./sessionClient";
import {
  calculate,
  metrics,
  teamsFor,
  type Ballot,
  type Metric,
} from "./score";

export function Avatar({
  person,
  name,
  fallback,
}: {
  person?: {
    uid: string;
    display?: string;
    has_avatar?: boolean;
    avatar_v?: number;
  };
  name?: string;
  fallback?: React.ReactNode;
}) {
  const [broken, setBroken] = useState(false);
  const label = person?.display || name || "";
  useEffect(
    () => setBroken(false),
    [person?.uid, person?.has_avatar, person?.avatar_v],
  );
  if (person?.has_avatar && !broken)
    return (
      <img
        src={`/api?task=avatar&uid=${encodeURIComponent(person.uid)}&v=${person.avatar_v || 0}`}
        alt={label || "Profile picture"}
        onError={() => setBroken(true)}
      />
    );
  return (
    <>
      {label && label !== "You" ? label[0].toUpperCase() : fallback ?? "?"}
    </>
  );
}
export function Account() {
  const [join, setJoin] = useState(false),
    [busy, setBusy] = useState(false),
    [error, tell] = useState("");
  return (
    <div className="signin panel">
      <div className="crest">
        <Landmark />
        <h2>IUBDC</h2>
        <p>Join the club to host a round and enter tournaments.</p>
        <a href="/">
          Back to home <ArrowRight />
        </a>
      </div>
      <form
        className="fields"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          tell("");
          const d = Object.fromEntries(new FormData(e.currentTarget));
          try {
            await request("account", {
              ...d,
              action: join ? "register" : "login",
            });
            const raw = new URLSearchParams(location.search).get("next") || "";
            const safe =
              raw === "setup"
                ? "/setup"
                : /^\/(setup|motions|tournaments|sessions|history|room|profile)(\?[^#]*)?$/.test(
                      raw,
                    )
                  ? raw
                  : "/profile";
            location.assign(safe);
          } catch (e) {
            tell((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>{join ? "Create a debater profile" : "Sign in"}</h2>
        {join && (
          <label>
            Display name
            <input name="display" maxLength={40} required />
          </label>
        )}
        <label>
          Username
          <input
            name="handle"
            autoComplete="username"
            minLength={3}
            maxLength={32}
            pattern="[A-Za-z0-9_]+"
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            autoComplete={join ? "new-password" : "current-password"}
            placeholder="At least 10 characters"
            minLength={10}
            maxLength={200}
            required
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? "One moment…" : join ? "Create profile" : "Sign in"}
        </button>
        <button
          type="button"
          className="plain"
          onClick={() => {
            tell("");
            setJoin(!join);
          }}
        >
          {join
            ? "Already a member? Sign in"
            : "New to IUBDC? Create an account"}
        </button>
      </form>
    </div>
  );
}
type Send = (data: any) => Promise<void>;
export function Credentials({
  handle,
  send,
}: {
  handle?: string;
  send?: Send;
}) {
  const [message, set] = useState("");
  return (
    <details className="panel">
      <summary>
        {handle ? "Change password" : "Create a debater profile"}
      </summary>
      <form
        className="fields"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          try {
            await request("account", {
              ...Object.fromEntries(new FormData(form)),
              ...(handle
                ? { handle, action: "changePassword" }
                : { action: "createMember" }),
            });
            form.reset();
            set(
              handle
                ? "Password updated. Other devices have been signed out."
                : "Member created.",
            );
            await send?.({ action: "read" });
          } catch (e) {
            set((e as Error).message);
          }
        }}
      >
        {handle ? (
          <label>
            Current password
            <input
              name="current"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
        ) : (
          <>
            <label>
              Display name
              <input name="display" maxLength={40} required />
            </label>
            <label>
              Username
              <input name="handle" required pattern="[a-zA-Z0-9_]{3,32}" />
            </label>
          </>
        )}
        <label>
          {handle ? "New password" : "Initial password"}
          <input
            type="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={10}
            maxLength={200}
          />
        </label>
        {message && <p role="status">{message}</p>}
        <button className="greenBtn">
          {handle ? "Change password" : "Create member"}
        </button>
      </form>
    </details>
  );
}
export function Directory({ club, send }: { club: Club; send: Send }) {
  const [term, filter] = useState("");
  const root = club.me.role === "super",
    members = club.people;
  const [edit, set] = useState("");
  return (
    <section className="panel directory">
      <div className="row spread">
        <h2>
          <ShieldCheck /> Member directory
        </h2>
        <button onClick={() => send({ action: "read" })}>
          <RefreshCw />
          Refresh
        </button>
      </div>
      <Credentials send={send} />
      <div className="counts">
        {[
          ["Accounts", members.length],
          [
            "Debaters signed in",
            members.filter((p) => p.role === "member" && p.logins > 0).length,
          ],
          ["Active in last 5 min", members.filter((p) => p.online).length],
          ["Total sign-ins", members.reduce((sum, p) => sum + p.logins, 0)],
        ].map(([label, n]) => (
          <div key={label}>
            <strong>{n}</strong>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <input
        value={term}
        aria-label="Find members"
        placeholder="Find by username, name or club"
        onChange={(e) => filter(e.target.value)}
      />
      {members
        .filter((p) =>
          [p.handle, p.display, p.club]
            .join(" ")
            .toLowerCase()
            .includes(term.toLowerCase()),
        )
        .map((p) => (
          <div key={p.uid} className="directoryRow">
            <div className="directoryMember">
              <span className="directoryAvatar">
                <Avatar person={p} name={p.display} />
              </span>
              <div>
                <strong>{p.display}</strong>
                <small>
                  @{p.handle} · {p.club || "Independent"}
                </small>
              </div>
            </div>
            <div>
              {p.role === "super"
                ? "Super admin"
                : p.role === "admin"
                  ? "Admin"
                  : "Debater"}
              <small>
                {p.hosted} hosted · {p.logins} sign-ins
              </small>
            </div>
            <div>
              {p.online ? "Active" : "Last sign-in"}
              <small>
                {p.last_login
                  ? new Date(p.last_login).toLocaleString()
                  : "Never"}
              </small>
            </div>
            <div className="row">
              {p.role !== "super" && (
                <>
                  <button onClick={() => set(edit === p.uid ? "" : p.uid)}>
                    Edit
                  </button>
                  {root && (
                    <>
                      <button
                        onClick={() =>
                          send({
                            action: "role",
                            uid: p.uid,
                            admin: p.role !== "admin",
                          })
                        }
                      >
                        {p.role === "admin" ? "Make debater" : "Make admin"}
                      </button>
                      <button
                        className="danger"
                        aria-label={"Delete " + p.handle}
                        onClick={() => {
                          if (
                            confirm(
                              "Permanently delete @" +
                                p.handle +
                                " and sign them out? Their public sessions remain.",
                            )
                          )
                            send({ action: "deleteMember", uid: p.uid });
                        }}
                      >
                        <Trash2 />
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
            {edit === p.uid && (
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault();
                  send({
                    ...Object.fromEntries(new FormData(e.currentTarget)),
                    action: "editMember",
                    uid: p.uid,
                    format: p.preferred,
                  });
                  set("");
                }}
              >
                <input
                  aria-label="Display name"
                  name="name"
                  defaultValue={p.display}
                  required
                />
                <input aria-label="Club" name="club" defaultValue={p.club} />
                <input aria-label="Bio" name="bio" defaultValue={p.bio} />
                <button>Save</button>
              </form>
            )}
          </div>
        ))}
    </section>
  );
}
export function BallotForm({
  format,
  onSave,
}: {
  format: number;
  onSave: (value: Ballot) => void | Promise<void>;
}) {
  const [metric, set] = useState<Metric>(format === 2 ? "bp" : "schools");
  const [error, tell] = useState(""),
    [busy, wait] = useState(false);
  const teams = teamsFor(format),
    rubric = metrics[metric];
  return (
    <form
      className="ballot"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        tell("");
        wait(true);
        const marks = teams.map((_, i) =>
          rubric.caps.map((_, k) => Number(data.get(i + "-" + k))),
        );
        try {
          await onSave(
            calculate(format, { metric, marks, reason: data.get("reason") }),
          );
        } catch (e) {
          tell((e as Error).message);
        } finally {
          wait(false);
        }
      }}
    >
      {format !== 2 && (
        <label>
          Scoring method
          <select
            value={metric}
            onChange={(e) => set(e.target.value as Metric)}
          >
            <option value="schools">World Schools–inspired</option>
            <option value="manual">Manual · 100 points</option>
          </select>
        </label>
      )}
      <small>
        {format === 2
          ? "Rank each team once, from first to fourth. Points are 3, 2, 1 and 0."
          : metric === "schools"
            ? "Team practice template. Weigh arguments, delivery and strategy."
            : "Award each bench up to 100 points. Explain your criteria below."}
      </small>
      {teams.map((team, i) => (
        <fieldset key={team + metric}>
          <legend>{team}</legend>
          <div className="row">
            {rubric.labels.map((label, k) => (
              <label key={k}>
                {label} / {rubric.caps[k]}
                <input
                  name={i + "-" + k}
                  type="number"
                  step={1}
                  required
                  min={format === 2 ? 1 : 0}
                  max={rubric.caps[k]}
                />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <label>
        Reason for decision
        <textarea
          name="reason"
          required
          maxLength={2000}
          placeholder="Which clash decided the round?"
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="primary">
        Submit ballot
      </button>
    </form>
  );
}
export function Scores({
  ballot: b,
  format: f,
}: {
  ballot: Ballot;
  format: number;
}) {
  const m = metrics[b.metric];
  return (
    <section className="scores">
      <h3>
        <Trophy />
        {b.winner} wins
      </h3>
      <small>{m.title}</small>
      {teamsFor(f).map((team, i) => (
        <div className="scoreRow" key={team}>
          <div>
            {team}
            <small>
              {m.labels.map((l, k) => l + " " + b.marks[i][k]).join(" · ")}
            </small>
          </div>
          <b>{b.totals[i]} pts</b>
        </div>
      ))}
    </section>
  );
}
type Session = {
  id: string;
  motion: string;
  format: number;
  created: string;
  state: string;
  turns: number;
  judge: string;
  host: string;
  log: Speech[];
  verdict: string;
  ballot?: Ballot;
  clips: number[];
  images: number[];
  speakers: string[];
};
const media = (id: string, kind: string, turn: number) =>
  "/api?task=archive&id=" + id + "&kind=" + kind + "&turn=" + turn;
export function Sessions({ club }: { club?: Club }) {
  const [data, set] = useState<Session[]>([]),
    [query, search] = useState(""),
    [page, go] = useState(0),
    [more, next] = useState(false),
    [id, select] = useState(""),
    [busy, wait] = useState(true),
    [error, tell] = useState(""),
    [version, reload] = useState(0);
  useEffect(
    () => select(new URLSearchParams(location.search).get("id") || ""),
    [],
  );
  useEffect(() => {
    let alive = true;
    wait(true);
    tell("");
    const h = setTimeout(
      () =>
        request(
          "archive&id=" +
            encodeURIComponent(id) +
            "&q=" +
            encodeURIComponent(query) +
            "&page=" +
            page,
        )
          .then((r) => {
            if (alive) {
              set(r.sessions);
              next(r.more);
            }
          })
          .catch((e) => {
            if (alive) tell(e.message);
          })
          .finally(() => {
            if (alive) wait(false);
          }),
      180,
    );
    return () => {
      alive = false;
      clearTimeout(h);
    };
  }, [query, page, id, version]);
  const admin = ["admin", "super"].includes(club?.me?.role || "");
  return (
    <>
      <section className="intro">
        <div className="wrap">
          <h1>{id ? "Session replay" : "Debate sessions"}</h1>
          {id ? (
            <a href="/sessions">← All public sessions</a>
          ) : (
            <>
              <p>
                Replay the speeches, compare the scores and read the judge’s
                decision.
              </p>
              <div className="searchline row">
                <label className="searchbox">
                  <Search />
                  <input
                    type="search"
                    aria-label="Search sessions"
                    placeholder="Search motions, speakers and winners"
                    value={query}
                    onChange={(e) => {
                      search(e.target.value);
                      go(0);
                    }}
                  />
                </label>
                <button className="gold" onClick={() => reload((v) => v + 1)}>
                  <RefreshCw />
                  Refresh
                </button>
              </div>
            </>
          )}
        </div>
      </section>
      <main className={"wrap archive " + (id ? "detail" : "")}>
        {error ? (
          <p role="alert">{error}</p>
        ) : busy ? (
          <p>Loading sessions…</p>
        ) : !data.length ? (
          <div className="blank">
            <Users />
            <h2>
              {id
                ? "Session unavailable"
                : query
                  ? "No matching sessions"
                  : "No public rounds yet"}
            </h2>
            <a className="greenBtn" href="/setup">
              Set up a debate
            </a>
          </div>
        ) : (
          data.map((r) => {
            const date = new Date(r.created).toLocaleString();
            if (!id)
              return (
                <a
                  className="sessionCard"
                  key={r.id}
                  href={"/sessions?id=" + r.id}
                >
                  <div className="sessionPhoto">
                    <img
                      loading="lazy"
                      src={
                        r.images.length
                          ? media(r.id, "image", r.images[0])
                          : "/hall.webp"
                      }
                      alt="Debate chamber"
                    />
                    <span>{r.state}</span>
                  </div>
                  <article>
                    <small>
                      {date} · {formats[r.format]}
                    </small>
                    <h2>{r.motion}</h2>
                    <div className="row">
                      <UserRound />
                      {r.host} · {r.turns} speeches
                    </div>
                    <div className="row spread">
                      <strong>
                        {r.ballot ? r.ballot.winner + " wins" : r.judge}
                      </strong>
                      <ArrowRight />
                    </div>
                  </article>
                </a>
              );
            return (
              <div className="replayGrid" key={r.id}>
                <div>
                  <p>
                    {date} · {formats[r.format]} · Hosted by {r.host}
                  </p>
                  <h2>{r.motion}</h2>
                  <div className="shots">
                    {r.images.map((i) => (
                      <a
                        href={media(id, "image", i)}
                        key={i}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <img
                          src={media(id, "image", i)}
                          alt={"Chamber during speech " + (i + 1)}
                        />
                      </a>
                    ))}
                  </div>
                  <h3>
                    <Clock3 />
                    Speech recordings
                  </h3>
                  {r.log.map((speech, i) => (
                    <section className="panel" key={i}>
                      <div className="row spread">
                        <h3>
                          {i + 1}. {speech.role}
                        </h3>
                        <b>{clock(speech.seconds)}</b>
                      </div>
                      <small>
                        {speech.speaker} · {speech.team}
                      </small>
                      {r.clips.includes(i) ? (
                        <audio
                          controls
                          preload="none"
                          src={media(id, "audio", i)}
                        />
                      ) : (
                        <small>
                          {speech.synthetic
                            ? "Virtual speech · transcript"
                            : "No audio uploaded"}
                        </small>
                      )}
                      {speech.text && <p>{speech.text}</p>}
                      {speech.feedback && (
                        <p className="feedback">{speech.feedback}</p>
                      )}
                    </section>
                  ))}
                </div>
                <aside className="panel">
                  <small>
                    {r.judge} · {r.state}
                  </small>
                  {r.ballot && <Scores ballot={r.ballot} format={r.format} />}
                  <p>
                    {r.verdict || r.ballot?.reason || "No decision submitted."}
                  </p>
                  {admin &&
                    ["Awaiting ballot", "Decided"].includes(r.state) && (
                      <details>
                        <summary>Manage ballot</summary>
                        <BallotForm
                          format={r.format}
                          onSave={async (ballot) => {
                            await request("sync", {
                              action: "moderate",
                              id,
                              ballot,
                            });
                            reload((v) => v + 1);
                          }}
                        />
                      </details>
                    )}
                  {club?.me?.role === "super" && (
                    <button
                      className="danger"
                      onClick={async () => {
                        if (
                          confirm(
                            "Delete this session and all its public media permanently?",
                          )
                        ) {
                          try {
                            await request("club", {
                              action: "deleteRound",
                              id,
                            });
                            location.assign("/sessions");
                          } catch (e) {
                            tell((e as Error).message);
                          }
                        }
                      }}
                    >
                      <Trash2 />
                      Delete session
                    </button>
                  )}
                </aside>
              </div>
            );
          })
        )}
        {!id && (page > 0 || more) && (
          <nav className="archivePages row">
            <button disabled={!page} onClick={() => go(page - 1)}>
              Previous
            </button>
            {page + 1}
            <button disabled={!more} onClick={() => go(page + 1)}>
              Next
            </button>
          </nav>
        )}
      </main>
    </>
  );
}
