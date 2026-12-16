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
  Mail,
} from "lucide-react";
import type { Club } from "./Club";
import { clock, formats, type Speech } from "./debate";
import { request } from "./sessionClient";
import { checkGmailPair, validateGmail } from "./emailValidation";
import {
  STANDARD_CHECKLIST,
  calculate,
  metrics,
  teamsFor,
  type Ballot,
  type CustomCriterion,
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
  const [mode, setMode] = useState<"login" | "join" | "forgot" | "code">(
      "login",
    ),
    [resetHandle, setResetHandle] = useState(""),
    [nextUrl, setNextUrl] = useState(""),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [error, tell] = useState("");
  useEffect(() => {
    const qs = new URLSearchParams(location.search);
    const n = qs.get("next") || "";
    if (n) setNextUrl(n);
    if (qs.get("mode") === "join") setMode("join");
    const gErr = qs.get("googleError");
    if (gErr) {
      tell(
        gErr === "not_configured"
          ? "Google sign-in is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel Environment Variables (and .env.local for localhost)."
          : gErr === "cancelled"
            ? "Google sign-in was cancelled."
            : gErr === "invalid_state"
              ? "Google sign-in session expired. Please try again."
              : gErr === "unverified_email"
                ? "Your Google account email must be verified to sign in."
                : gErr === "token_exchange"
                  ? "Google sign-in rejected the callback. Check your Authorized Redirect URI and Google Client Secret."
                  : "Google sign-in could not be completed. Please try again.",
      );
    }
  }, []);
  const finish = () => {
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
  };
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
          setStatus("");
          const d = Object.fromEntries(new FormData(e.currentTarget));
          try {
            if (mode === "forgot") {
              const handle = String(d.handle || "").trim().toLowerCase();
              const gmail = validateGmail(d.email);
              if (!gmail.ok) {
                tell(gmail.error);
                return;
              }
              const res = await request("account", {
                ...d,
                email: gmail.email,
                action: "forgotPassword",
              });
              setResetHandle(handle);
              if (res.mode === "code") {
                setMode("code");
                setStatus("We sent a 6-digit code to your email.");
              } else {
                setStatus(
                  "Reset request recorded. Ask the IUBDC super admin to reset your password in the Member directory.",
                );
              }
              return;
            }
            if (mode === "code") {
              await request("account", {
                ...d,
                handle: resetHandle,
                action: "resetPassword",
              });
              finish();
              return;
            }
            if (mode === "join") {
              const pairErr = checkGmailPair(d.email, d.emailConfirm);
              if (pairErr) {
                tell(pairErr);
                return;
              }
            }
            await request("account", {
              ...d,
              ...(d.email ? { email: String(d.email).trim().toLowerCase() } : {}),
              action: mode === "join" ? "register" : "login",
            });
            finish();
          } catch (err) {
            tell((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>
          {mode === "join"
            ? "Create a debater profile"
            : mode === "forgot" || mode === "code"
              ? "Reset password"
              : "Sign in"}
        </h2>
        {mode === "join" && (
          <>
            <label>
              Display name
              <input name="display" maxLength={40} required />
            </label>
            <label>
              Gmail or .edu email
              <input
                type="email"
                name="email"
                autoComplete="email"
                placeholder="name@gmail.com or 2331430@iub.edu.bd"
                maxLength={120}
                required
                onChange={(e) => {
                  const v = e.currentTarget.value.trim();
                  const r = v ? validateGmail(v) : null;
                  e.currentTarget.setCustomValidity(r && !r.ok ? r.error : "");
                  const confirmEl =
                    e.currentTarget.form?.querySelector<HTMLInputElement>(
                      'input[name="emailConfirm"]',
                    );
                  if (confirmEl) {
                    const cv = confirmEl.value.trim();
                    confirmEl.setCustomValidity(cv ? checkGmailPair(v, cv) : "");
                  }
                  tell("");
                }}
              />
            </label>
            <label>
              Confirm email address
              <input
                type="email"
                name="emailConfirm"
                autoComplete="email"
                placeholder="Re-enter your Gmail or .edu email"
                maxLength={120}
                required
                onChange={(e) => {
                  const primary = e.currentTarget.form?.querySelector<HTMLInputElement>(
                    'input[name="email"]',
                  )?.value;
                  const v = e.currentTarget.value.trim();
                  if (!v) {
                    e.currentTarget.setCustomValidity("");
                  } else {
                    const err = checkGmailPair(primary, v);
                    e.currentTarget.setCustomValidity(err);
                  }
                  tell("");
                }}
              />
            </label>
          </>
        )}
        {mode === "code" ? (
          <>
            <label>
              6-digit email code
              <input
                name="code"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                placeholder="123456"
                required
              />
            </label>
            <label>
              New password
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                minLength={8}
                maxLength={200}
                required
              />
            </label>
          </>
        ) : (
          <>
            <label>
              Username
              <input
                name="handle"
                autoComplete="username"
                defaultValue={mode === "forgot" ? resetHandle : ""}
                minLength={3}
                maxLength={32}
                pattern="[A-Za-z0-9_]+"
                required
              />
            </label>
            {mode === "forgot" ? (
              <label>
                Registered email
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="name@gmail.com or 2331430@iub.edu.bd"
                  maxLength={120}
                  required
                  onChange={(e) => {
                    const v = e.currentTarget.value.trim();
                    const r = v ? validateGmail(v) : null;
                    e.currentTarget.setCustomValidity(r && !r.ok ? r.error : "");
                    tell("");
                  }}
                />
              </label>
            ) : (
              <label>
                Password
                <input
                  type="password"
                  name="password"
                  autoComplete={
                    mode === "join" ? "new-password" : "current-password"
                  }
                  placeholder="At least 8 characters"
                  minLength={8}
                  maxLength={200}
                  required
                />
              </label>
            )}
          </>
        )}
        {status && <p role="status">{status}</p>}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy
            ? "One moment…"
            : mode === "join"
              ? "Create profile"
              : mode === "forgot"
                ? "Continue"
                : mode === "code"
                  ? "Save new password"
                  : "Sign in"}
        </button>
        {(mode === "login" || mode === "join") && (
          <>
            <div className="authDivider" aria-hidden="true">
              <span>or</span>
            </div>
            <a
              className="googleBtn"
              href={(() => {
                const p = new URLSearchParams();
                if (nextUrl) p.set("next", nextUrl);
                if (mode === "join") p.set("mode", "join");
                const q = p.toString();
                return "/api/auth/google" + (q ? "?" + q : "");
              })()}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
                />
                <path
                  fill="#34A853"
                  d="M3.6 7.4l3.2 2.3C7.7 7.7 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 8.3 2.5 5.1 4.6 3.6 7.4z"
                />
                <path
                  fill="#FBBC05"
                  d="M12 21.5c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.6-1.9 1-3.4 1-3.8 0-5.1-2.5-5.4-3.8l-3.2 2.4c1.5 3 4.7 5.1 8.6 5.1z"
                />
                <path
                  fill="#4285F4"
                  d="M21.1 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.2-1 2.2-2 2.9l2.9 2.4c1.7-1.6 2.8-4.1 2.8-7.6z"
                />
              </svg>
              <span>
                {mode === "join"
                  ? "Sign up with Google"
                  : "Continue with Google"}
              </span>
            </a>
          </>
        )}
        {mode === "login" && (
          <button
            type="button"
            className="plain"
            onClick={() => {
              tell("");
              setStatus("");
              setMode("forgot");
            }}
          >
            Forgot password?
          </button>
        )}
        <button
          type="button"
          className="plain"
          onClick={() => {
            tell("");
            setStatus("");
            setMode(mode === "login" ? "join" : "login");
          }}
        >
          {mode === "login"
            ? "New to IUBDC? Create an account"
            : "Back to sign in"}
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
          const fd = Object.fromEntries(new FormData(form));
          if (!handle) {
            const pairErr = checkGmailPair(fd.email, fd.emailConfirm);
            if (pairErr) {
              set(pairErr);
              return;
            }
          }
          try {
            await request("account", {
              ...fd,
              ...(fd.email ? { email: String(fd.email).trim().toLowerCase() } : {}),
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
              Gmail or .edu email
              <input
                type="email"
                name="email"
                placeholder="name@gmail.com or 2331430@iub.edu.bd"
                maxLength={120}
                required
                onChange={(e) => {
                  const v = e.currentTarget.value.trim();
                  const r = v ? validateGmail(v) : null;
                  e.currentTarget.setCustomValidity(r && !r.ok ? r.error : "");
                  const confirmEl =
                    e.currentTarget.form?.querySelector<HTMLInputElement>(
                      'input[name="emailConfirm"]',
                    );
                  if (confirmEl) {
                    const cv = confirmEl.value.trim();
                    confirmEl.setCustomValidity(cv ? checkGmailPair(v, cv) : "");
                  }
                  set("");
                }}
              />
            </label>
            <label>
              Confirm email address
              <input
                type="email"
                name="emailConfirm"
                placeholder="Re-enter Gmail or .edu email"
                maxLength={120}
                required
                onChange={(e) => {
                  const primary = e.currentTarget.form?.querySelector<HTMLInputElement>(
                    'input[name="email"]',
                  )?.value;
                  const v = e.currentTarget.value.trim();
                  if (!v) {
                    e.currentTarget.setCustomValidity("");
                  } else {
                    e.currentTarget.setCustomValidity(checkGmailPair(primary, v));
                  }
                  set("");
                }}
              />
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
            placeholder="At least 8 characters"
            required
            minLength={8}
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
  const [editError, setEditError] = useState("");
  const [resetUid, setResetUid] = useState("");
  const [notifying, setNotifying] = useState(false);
  const [notifyStatus, setNotifyStatus] = useState<{
    text: string;
    ok?: boolean;
    recipients?: string[];
  }>();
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
      <details className="panel">
        <summary>
          <Mail /> Send email notification
        </summary>
        <form
          className="fields"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const d = Object.fromEntries(new FormData(form));
            setNotifying(true);
            setNotifyStatus(undefined);
            try {
              const res = await request("club", { ...d, action: "notify" });
              form.reset();
              setNotifyStatus({
                ok: true,
                text: `Sent directly from ${res.from} to ${res.sent} member(s)${res.bcc?.length ? " in BCC" : ""}.`,
                recipients: res.bcc?.length ? res.bcc : [res.to],
              });
            } catch (err) {
              setNotifyStatus({ text: (err as Error).message });
            } finally {
              setNotifying(false);
            }
          }}
        >
          <label>
            Send to (BCC when broadcasting to all)
            <select name="uid" defaultValue="">
              <option value="">
                All registered members with email (
                {
                  members.filter(
                    (p) =>
                      p.email &&
                      p.email.toLowerCase() !== "iubdcofficial@gmail.com",
                  ).length
                }
                )
              </option>
              {members
                .filter((p) => p.email)
                .map((p) => (
                  <option key={p.uid} value={p.uid}>
                    {p.display} ({p.email})
                  </option>
                ))}
            </select>
          </label>
          <label>
            Subject
            <input name="subject" maxLength={120} required />
          </label>
          <label>
            Message
            <textarea name="message" maxLength={2000} required />
          </label>
          {notifyStatus && (
            <div role={notifyStatus.ok ? "status" : "alert"} className="fields">
              <p>{notifyStatus.text}</p>
              {notifyStatus.recipients && (
                <small>
                  BCC / Recipients: {notifyStatus.recipients.join(", ")}
                </small>
              )}
            </div>
          )}
          <button className="greenBtn" disabled={notifying}>
            {notifying ? "Sending…" : "Send notification"}
          </button>
        </form>
      </details>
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
          [p.handle, p.display, p.email || "", p.club]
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
                  @{p.handle} · {p.email || "No email"} ·{" "}
                  {p.club || "Independent"}
                </small>
                {p.reset_requested && (
                  <small className="danger">Password reset requested</small>
                )}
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
                  <button
                    onClick={() => {
                      setEditError("");
                      set(edit === p.uid ? "" : p.uid);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    onClick={() =>
                      setResetUid(resetUid === p.uid ? "" : p.uid)
                    }
                  >
                    Reset password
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
                  const d = Object.fromEntries(new FormData(e.currentTarget));
                  const rawEmail = String(d.email || "").trim();
                  if (rawEmail) {
                    const gmail = validateGmail(rawEmail);
                    if (!gmail.ok) {
                      setEditError(gmail.error);
                      return;
                    }
                    d.email = gmail.email;
                  }
                  setEditError("");
                  send({
                    ...d,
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
                <input
                  aria-label="Email"
                  name="email"
                  type="email"
                  maxLength={120}
                  placeholder="name@gmail.com or 2331430@iub.edu.bd"
                  defaultValue={p.email || ""}
                  onChange={(e) => {
                    const v = e.currentTarget.value.trim();
                    const r = v ? validateGmail(v) : null;
                    e.currentTarget.setCustomValidity(r && !r.ok ? r.error : "");
                    setEditError("");
                  }}
                />
                <input aria-label="Club" name="club" defaultValue={p.club} />
                <input aria-label="Bio" name="bio" defaultValue={p.bio} />
                <button>Save</button>
                {editError && (
                  <small className="danger" role="alert">
                    {editError}
                  </small>
                )}
              </form>
            )}
            {resetUid === p.uid && (
              <form
                className="row"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const pw = String(new FormData(form).get("password") || "");
                  try {
                    await request("account", {
                      action: "adminResetPassword",
                      uid: p.uid,
                      password: pw,
                    });
                    setResetUid("");
                    await send({ action: "read" });
                  } catch (err) {
                    alert((err as Error).message);
                  }
                }}
              >
                <input
                  aria-label="New password"
                  name="password"
                  type="password"
                  minLength={8}
                  maxLength={200}
                  placeholder="New password (at least 8 chars)"
                  required
                />
                <button className="greenBtn">Set password</button>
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
  const [metric, set] = useState<Metric>("checklist");
  const teams = teamsFor(format);
  const [checked, setChecked] = useState<string[][]>(() => teams.map(() => []));
  const [bonuses, setBonuses] = useState<number[]>(() => teams.map(() => 0));
  const [customCriteria, setCustomCriteria] = useState<CustomCriterion[]>([
    { label: "Arguments & Logic", cap: 40 },
    { label: "Rebuttal & Clash", cap: 30 },
    { label: "Delivery & Strategy", cap: 30 },
  ]);
  const [teamFeedback, setTeamFeedback] = useState<string[]>(() =>
    teams.map(() => ""),
  );
  const [error, tell] = useState(""),
    [busy, wait] = useState(false);
  const rubric = metrics[metric];

  const checklistTotal = (teamIdx: number) =>
    (checked[teamIdx] || []).reduce((sum, id) => {
      const found = STANDARD_CHECKLIST.find((x) => x.id === id);
      return sum + (found?.points || 0);
    }, 0) + (bonuses[teamIdx] || 0);

  const toggleItem = (teamIdx: number, itemId: string) => {
    setChecked((prev) =>
      prev.map((arr, i) =>
        i !== teamIdx
          ? arr
          : arr.includes(itemId)
            ? arr.filter((x) => x !== itemId)
            : [...arr, itemId],
      ),
    );
  };

  return (
    <form
      className="ballot"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        tell("");
        wait(true);
        try {
          let payload: any;
          if (metric === "checklist") {
            payload = {
              metric: "checklist",
              checked,
              bonuses,
              teamFeedback,
              reason: data.get("reason"),
            };
          } else if (metric === "custom") {
            const marks = teams.map((_, i) =>
              customCriteria.map((_, k) => Number(data.get(`c-${i}-${k}`))),
            );
            payload = {
              metric: "custom",
              customCriteria,
              marks,
              teamFeedback,
              reason: data.get("reason"),
            };
          } else {
            const marks = teams.map((_, i) =>
              rubric.caps.map((_, k) => Number(data.get(i + "-" + k))),
            );
            payload = {
              metric,
              marks,
              teamFeedback,
              reason: data.get("reason"),
            };
          }
          await onSave(calculate(format, payload));
        } catch (err) {
          tell((err as Error).message);
        } finally {
          wait(false);
        }
      }}
    >
      <label>
        Judge rubric
        <select
          value={metric}
          onChange={(e) => set(e.target.value as Metric)}
        >
          <option value="checklist">Standardized checklist (tick to score)</option>
          <option value="custom">Custom judge rubric (your own criteria)</option>
          {format === 2 ? (
            <option value="bp">BP placement (1st – 4th)</option>
          ) : (
            <>
              <option value="schools">World Schools (Content / Style / Strategy)</option>
              <option value="manual">Manual total (0 – 100 pts)</option>
            </>
          )}
        </select>
      </label>

      {metric === "checklist" && (
        <div className="fields">
          <small>
            Tick the capabilities each team demonstrated. Points total
            automatically (out of 100).
          </small>
          {teams.map((team, i) => (
            <fieldset key={team + "-chk"} className="rubricBox">
              <legend>
                {team} · <strong>{checklistTotal(i)} pts</strong>
              </legend>
              <div className="checklistGrid">
                {STANDARD_CHECKLIST.map((item) => (
                  <label key={item.id} className="checkItem">
                    <input
                      type="checkbox"
                      checked={(checked[i] || []).includes(item.id)}
                      onChange={() => toggleItem(i, item.id)}
                    />
                    <span>
                      {item.label} <small>(+{item.points})</small>
                    </span>
                  </label>
                ))}
              </div>
              <label className="tieRow">
                Tie-breaker adjustment (-5 to +5)
                <input
                  type="number"
                  min={-5}
                  max={5}
                  step={1}
                  value={bonuses[i] || 0}
                  onChange={(e) => {
                    const n = Math.max(-5, Math.min(5, Number(e.target.value) || 0));
                    setBonuses((prev) => prev.map((v, idx) => (idx === i ? n : v)));
                  }}
                />
              </label>
              <input
                type="text"
                maxLength={500}
                placeholder={`Optional remark for ${team}…`}
                value={teamFeedback[i] || ""}
                onChange={(e) =>
                  setTeamFeedback((prev) =>
                    prev.map((v, idx) => (idx === i ? e.target.value : v)),
                  )
                }
              />
            </fieldset>
          ))}
        </div>
      )}

      {metric === "custom" && (
        <div className="fields">
          <small>
            Define your own scoring criteria (up to 6), then score each team.
          </small>
          <div className="customCriteriaEditor">
            {customCriteria.map((cr, idx) => (
              <div key={idx} className="row customCritRow">
                <input
                  type="text"
                  maxLength={48}
                  value={cr.label}
                  placeholder="Criterion name"
                  required
                  onChange={(e) =>
                    setCustomCriteria((prev) =>
                      prev.map((item, k) =>
                        k === idx ? { ...item, label: e.target.value } : item,
                      ),
                    )
                  }
                />
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={cr.cap}
                  aria-label="Max points"
                  required
                  onChange={(e) =>
                    setCustomCriteria((prev) =>
                      prev.map((item, k) =>
                        k === idx
                          ? { ...item, cap: Math.max(1, Math.min(100, Number(e.target.value) || 10)) }
                          : item,
                      ),
                    )
                  }
                />
                {customCriteria.length > 1 && (
                  <button
                    type="button"
                    className="plain danger"
                    onClick={() =>
                      setCustomCriteria((prev) => prev.filter((_, k) => k !== idx))
                    }
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            {customCriteria.length < 6 && (
              <button
                type="button"
                className="plain"
                onClick={() =>
                  setCustomCriteria((prev) => [
                    ...prev,
                    { label: `Criterion ${prev.length + 1}`, cap: 20 },
                  ])
                }
              >
                + Add rubric criterion
              </button>
            )}
          </div>
          {teams.map((team, i) => (
            <fieldset key={team + "-custom"} className="rubricBox">
              <legend>{team}</legend>
              <div className="row">
                {customCriteria.map((cr, k) => (
                  <label key={k}>
                    {cr.label || `Criterion ${k + 1}`} / {cr.cap}
                    <input
                      name={`c-${i}-${k}`}
                      type="number"
                      step={1}
                      required
                      min={0}
                      max={cr.cap}
                    />
                  </label>
                ))}
              </div>
              <input
                type="text"
                maxLength={500}
                placeholder={`Optional remark for ${team}…`}
                value={teamFeedback[i] || ""}
                onChange={(e) =>
                  setTeamFeedback((prev) =>
                    prev.map((v, idx) => (idx === i ? e.target.value : v)),
                  )
                }
              />
            </fieldset>
          ))}
        </div>
      )}

      {metric !== "checklist" && metric !== "custom" && (
        <>
          <small>
            {metric === "bp"
              ? "Rank each team once, from first to fourth. Points are 3, 2, 1 and 0."
              : metric === "schools"
                ? "Weigh Content, Style and Strategy for each bench."
                : "Award each bench up to 100 points."}
          </small>
          {teams.map((team, i) => (
            <fieldset key={team + metric} className="rubricBox">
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
                      min={metric === "bp" ? 1 : 0}
                      max={rubric.caps[k]}
                    />
                  </label>
                ))}
              </div>
              <input
                type="text"
                maxLength={500}
                placeholder={`Optional remark for ${team}…`}
                value={teamFeedback[i] || ""}
                onChange={(e) =>
                  setTeamFeedback((prev) =>
                    prev.map((v, idx) => (idx === i ? e.target.value : v)),
                  )
                }
              />
            </fieldset>
          ))}
        </>
      )}

      <label>
        Judge’s overall remarks &amp; reason for decision
        <textarea
          name="reason"
          required
          maxLength={2000}
          placeholder="Which clash decided the round? Key feedback for both benches…"
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="primary">
        Submit official ballot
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
  const m = metrics[b.metric] || metrics.manual;
  const checklistLabels = new Map<string, string>(
    STANDARD_CHECKLIST.map((x) => [x.id, x.label]),
  );
  return (
    <section className="scores">
      <h3>
        <Trophy />
        {b.winner} wins
      </h3>
      <small>{m.title}</small>
      {teamsFor(f).map((team, i) => (
        <div className="scoreCardTeam" key={team}>
          <div className="scoreRow">
            <div>
              <strong>{team}</strong>
              {b.metric === "custom" && b.customCriteria ? (
                <small>
                  {b.customCriteria
                    .map((c, k) => `${c.label} ${b.marks[i]?.[k] ?? 0}/${c.cap}`)
                    .join(" · ")}
                </small>
              ) : b.metric !== "checklist" ? (
                <small>
                  {m.labels.map((l, k) => l + " " + (b.marks[i]?.[k] ?? 0)).join(" · ")}
                </small>
              ) : null}
            </div>
            <b>{b.totals[i]} pts</b>
          </div>
          {b.metric === "checklist" && b.checked?.[i]?.length ? (
            <div className="tickBadges">
              {b.checked[i].map((id) => (
                <span key={id} className="tickBadge">
                  ✓ {checklistLabels.get(id) || id}
                </span>
              ))}
            </div>
          ) : null}
          {b.teamFeedback?.[i] && (
            <p className="teamRemark">“{b.teamFeedback[i]}”</p>
          )}
        </div>
      ))}
      {b.reason && (
        <div className="judgeReasonCard">
          <small>Judge’s remarks</small>
          <p>{b.reason}</p>
        </div>
      )}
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
type RoomSlot = {
  index: number;
  role: string;
  side: 0 | 1;
  takenByUid: string;
  takenByName: string;
};
type RoomListing = {
  id: string;
  motion: string;
  format: number;
  host_side: number;
  opponent_mode: string;
  judge_mode: string;
  gov_name: string;
  opp_name: string;
  judge_name: string;
  slots?: RoomSlot[];
  gov_open: boolean;
  opp_open: boolean;
  judge_open: boolean;
  stage: string;
  round_id?: string;
  host_name: string;
  host_participates?: boolean;
  peer_count?: number;
  is_mine: boolean;
  is_judge?: boolean;
  is_seated?: boolean;
  is_kicked?: boolean;
  can_close?: boolean;
  my_slots?: number[];
  locked_room_id?: string | null;
  locked_room_motion?: string;
};
const media = (id: string, kind: string, turn: number) =>
  "/api?task=archive&id=" + id + "&kind=" + kind + "&turn=" + turn;
export function Sessions({ club }: { club?: Club }) {
  const [data, set] = useState<Session[]>([]),
    [rooms, setRooms] = useState<RoomListing[]>([]),
    [selectedSlots, setSelectedSlots] = useState<Record<string, number>>({}),
    [joining, setJoining] = useState(""),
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
    const load = (quiet = false) =>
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
            setRooms(r.rooms || []);
            next(r.more);
          }
        })
        .catch((e) => {
          if (alive && !quiet) tell(e.message);
        })
        .finally(() => {
          if (alive && !quiet) wait(false);
        });
    const h = setTimeout(() => void load(false), 180);
    const poll =
      !id && page === 0
        ? window.setInterval(() => void load(true), 5000)
        : undefined;
    return () => {
      alive = false;
      clearTimeout(h);
      clearInterval(poll);
    };
  }, [query, page, id, version]);
  async function joinRoom(
    roomId: string,
    role: "gov" | "opp" | "judge" | "admin",
    slot?: number,
  ) {
    setJoining(roomId + role);
    tell("");
    try {
      const res = await request("roomJoin", {
        id: roomId,
        role,
        ...(slot !== undefined ? { slot } : {}),
      });
      if (res.roomUrl) {
        location.assign(res.roomUrl);
      } else if (res.invite) {
        location.assign("/room" + res.invite);
      } else if (res.memberUrl) {
        location.assign(res.memberUrl);
      }
    } catch (e) {
      tell((e as Error).message);
      reload((v) => v + 1);
    } finally {
      setJoining("");
    }
  }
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
        {!id &&
          (() => {
            const lockInfo = rooms.find((rm) => rm.locked_room_id);
            if (!lockInfo?.locked_room_id) return null;
            return (
              <div className="panel activeSessionBanner row spread">
                <div>
                  <strong>Active session in progress</strong>
                  <p>
                    You left “{lockInfo.locked_room_motion}” before it ended.
                    Rejoin that room or wait for it to close before joining
                    another session.
                  </p>
                </div>
                <a
                  className="greenBtn"
                  href={"/room?room=" + lockInfo.locked_room_id}
                >
                  Rejoin your room
                </a>
              </div>
            );
          })()}
        {!id && rooms.length > 0 && (
          <section className="liveRooms">
            <div className="row spread">
              <h2>Live &amp; open debate rooms</h2>
              <small>{rooms.length} active</small>
            </div>
            <div className="roomGrid">
              {rooms.map((r) => {
                const slots = r.slots || [];
                const govSlots = slots.filter((s) => s.side === 0);
                const oppSlots = slots.filter((s) => s.side === 1);
                const openGov = govSlots.filter((s) => !s.takenByUid);
                const openOpp = oppSlots.filter((s) => !s.takenByUid);
                const govChoice =
                  selectedSlots[r.id + "-0"] ?? openGov[0]?.index;
                const oppChoice =
                  selectedSlots[r.id + "-1"] ?? openOpp[0]?.index;
                return (
                  <article key={r.id} className="panel roomCard">
                    <div className="row spread">
                      <span
                        className={
                          "roomBadge " + (r.stage === "Live" ? "live" : "")
                        }
                      >
                        {r.stage === "Live" ? "Live debate" : "Open lobby"}
                      </span>
                      <small>
                        {formats[r.format]}
                        {typeof r.peer_count === "number"
                          ? ` · ${r.peer_count} online`
                          : ""}
                      </small>
                    </div>
                    <h3>{r.motion}</h3>
                    <small>
                      {r.host_participates === false
                        ? `Pre-created by ${r.host_name}`
                        : `Opened by ${r.host_name}`}
                    </small>
                    <div className="seatRow">
                      <div>
                        <small>Government</small>
                        <strong>
                          {openGov.length
                            ? `${openGov.length} open spot${openGov.length > 1 ? "s" : ""}`
                            : r.gov_name || "Full"}
                        </strong>
                        {govSlots.map((s) => (
                          <span key={s.index} className="slotLine">
                            {s.role.replace("Government ", "Gov. ")}:{" "}
                            {s.takenByUid ? s.takenByName : "Open"}
                          </span>
                        ))}
                      </div>
                      <div>
                        <small>Opposition</small>
                        <strong>
                          {openOpp.length
                            ? `${openOpp.length} open spot${openOpp.length > 1 ? "s" : ""}`
                            : r.opp_name || "Full"}
                        </strong>
                        {oppSlots.map((s) => (
                          <span key={s.index} className="slotLine">
                            {s.role.replace("Opposition ", "Opp. ")}:{" "}
                            {s.takenByUid ? s.takenByName : "Open"}
                          </span>
                        ))}
                      </div>
                      <div>
                        <small>Judge</small>
                        <strong>
                          {r.judge_open
                            ? "Open seat"
                            : r.judge_name || "Judge seated"}
                        </strong>
                      </div>
                    </div>
                    {r.is_kicked ? (
                      <small className="danger">
                        You were removed from this debate room.
                      </small>
                    ) : r.locked_room_id ? (
                      <div className="row roomActions">
                        <small>
                          Finish or rejoin your active session before joining
                          another room.
                        </small>
                        <a
                          className="gold"
                          href={"/room?room=" + r.id + "&watch=1"}
                        >
                          Spectate as audience
                        </a>
                      </div>
                    ) : (
                      <>
                        {!r.is_judge &&
                          (r.my_slots?.length || 0) < 2 &&
                          (r.gov_open || r.opp_open) && (
                            <div className="slotPickers">
                              {r.gov_open && (
                                <div className="joinSideRow">
                                  <select
                                    aria-label="Government speaker role"
                                    value={govChoice ?? ""}
                                    onChange={(e) =>
                                      setSelectedSlots((prev) => ({
                                        ...prev,
                                        [r.id + "-0"]: Number(e.target.value),
                                      }))
                                    }
                                  >
                                    {govSlots.map((s) => (
                                      <option
                                        key={s.index}
                                        value={s.index}
                                        disabled={!!s.takenByUid}
                                      >
                                        {s.role}
                                        {s.takenByUid
                                          ? ` (Taken: ${s.takenByName})`
                                          : " (Open)"}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    className="greenBtn"
                                    disabled={
                                      !!joining || govChoice === undefined
                                    }
                                    onClick={() =>
                                      joinRoom(r.id, "gov", govChoice)
                                    }
                                  >
                                    {joining === r.id + "gov"
                                      ? "Joining…"
                                      : "Join as Government"}
                                  </button>
                                </div>
                              )}
                              {r.opp_open && (
                                <div className="joinSideRow">
                                  <select
                                    aria-label="Opposition speaker role"
                                    value={oppChoice ?? ""}
                                    onChange={(e) =>
                                      setSelectedSlots((prev) => ({
                                        ...prev,
                                        [r.id + "-1"]: Number(e.target.value),
                                      }))
                                    }
                                  >
                                    {oppSlots.map((s) => (
                                      <option
                                        key={s.index}
                                        value={s.index}
                                        disabled={!!s.takenByUid}
                                      >
                                        {s.role}
                                        {s.takenByUid
                                          ? ` (Taken: ${s.takenByName})`
                                          : " (Open)"}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    className="greenBtn"
                                    disabled={
                                      !!joining || oppChoice === undefined
                                    }
                                    onClick={() =>
                                      joinRoom(r.id, "opp", oppChoice)
                                    }
                                  >
                                    {joining === r.id + "opp"
                                      ? "Joining…"
                                      : "Join as Opposition"}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        <div className="row roomActions">
                          {(r.is_seated || r.is_mine) && (
                            <a
                              className="greenBtn"
                              href={"/room?room=" + r.id}
                            >
                              {r.is_judge
                                ? "Enter as Judge"
                                : r.is_seated
                                  ? "Enter room"
                                  : "Open room"}
                            </a>
                          )}
                          {r.judge_open && (
                            <button
                              disabled={!!joining}
                              onClick={() => joinRoom(r.id, "judge")}
                            >
                              {joining === r.id + "judge"
                                ? "Joining…"
                                : "Join as Judge"}
                            </button>
                          )}
                          {admin && !r.is_judge && (
                            <button
                              disabled={!!joining}
                              onClick={() => joinRoom(r.id, "admin")}
                            >
                              {joining === r.id + "admin"
                                ? "Joining…"
                                : "Join as Moderator"}
                            </button>
                          )}
                          <a
                            className="gold"
                            href={"/room?room=" + r.id + "&watch=1"}
                          >
                            Spectate as audience
                          </a>
                          {(admin || r.can_close) && (
                            <button
                              className="danger"
                              onClick={async () => {
                                if (!confirm("Close this debate room for everyone?"))
                                  return;
                                await request("roomClose", { id: r.id }).catch(
                                  () => {},
                                );
                                reload((v) => v + 1);
                              }}
                            >
                              Close room
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}
        {error ? (
          <p role="alert">{error}</p>
        ) : busy ? (
          <p>Loading sessions…</p>
        ) : !data.length && !rooms.length ? (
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
