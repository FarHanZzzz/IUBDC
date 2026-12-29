"use client";
import { useState, useEffect, useMemo, useRef } from "react";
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
  X,
  BarChart3,
  Gavel,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  Bell,
  BellRing,
  CheckCheck,
  Volume2,
  VolumeX,
  Megaphone,
} from "lucide-react";
import {
  playFollow,
  playUnfollow,
  playFollowedBy,
  playNotification,
  playClick,
  playSuccess,
  playDismiss,
  playClearAll,
  playBellOpen,
  isUiSoundEnabled,
  setUiSoundEnabled,
} from "./sounds";
import type { Club, MyDebateEntry, AvailabilitySlot } from "./Club";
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
        {mode === "login" && (
          <small style={{ color: "#6b5570", lineHeight: 1.45 }}>
            Allowed emails: <strong>@gmail.com</strong> or{" "}
            <strong>.edu</strong> (e.g. <code>@iub.edu.bd</code>). Forgot your
            username? Sign in with Google below or ask an IUBDC admin.
          </small>
        )}
        {mode === "forgot" && (
          <small style={{ color: "#6b5570", lineHeight: 1.45 }}>
            Enter your username and registered Gmail / .edu email. Forgot your
            username? Sign in with Google or contact an IUBDC super admin.
          </small>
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
type Send = (data: any) => Promise<boolean | void>;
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
function fmt12Time(hhmm: string) {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${mStr || "00"} ${ampm}`;
}

const LOCAL_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

type NotifItem = {
  id: string;
  actor_uid: string | null;
  kind: string;
  title: string;
  body: string;
  seen: boolean;
  created: string;
  actor_display?: string;
  actor_handle?: string;
  actor_role?: string;
  actor_has_avatar?: boolean;
  actor_avatar_v?: number;
};

type FollowedSchedule = {
  uid: string;
  display: string;
  handle: string;
  club: string;
  preferred: number;
  availability: AvailabilitySlot[];
  has_avatar?: boolean;
  avatar_v?: number;
  online: boolean;
};

function shortAgo(iso: string) {
  const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (sec < 60) return "Just now";
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

function SwipeableNotifItem({
  item,
  index,
  clearingAll,
  onOpen,
  onClear,
}: {
  item: NotifItem;
  index: number;
  clearingAll: boolean;
  onOpen: () => void;
  onClear: (id: string) => void;
}) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dismissDir, setDismissDir] = useState<-1 | 0 | 1>(0);
  const touchRef = useRef<{
    x: number;
    y: number;
    locked: "h" | "v" | null;
    moved: boolean;
  } | null>(null);

  const triggerDismiss = (dir: -1 | 1) => {
    if (dismissDir !== 0) return;
    playDismiss();
    setDragging(false);
    setDismissDir(dir);
    window.setTimeout(() => onClear(item.id), 250);
  };

  const isAnnounce = item.kind === "announcement";
  const exiting = dismissDir !== 0 || clearingAll;
  const swipeTransform =
    dismissDir !== 0
      ? `translateX(${dismissDir * 115}%)`
      : clearingAll
        ? "translateX(108%)"
        : dx !== 0
          ? `translateX(${dx}px)`
          : "translateX(0)";

  return (
    <div
      className={
        "notifSwipeWrap" +
        (exiting ? " clearing" : "") +
        (dragging ? " dragging" : "")
      }
      style={
        clearingAll
          ? { transitionDelay: `${Math.min(index * 28, 160)}ms` }
          : undefined
      }
    >
      <div
        className={"notifSwipeBg" + (dx < -8 ? " right" : " left")}
        aria-hidden="true"
      >
        <span>Clear</span>
      </div>
      <div
        className={
          "notifCardSurface" +
          (isAnnounce ? " announcement" : "") +
          (item.seen ? "" : " unread")
        }
        style={{
          transform: swipeTransform,
          opacity: exiting
            ? 0
            : dragging
              ? Math.max(0.35, 1 - Math.abs(dx) / 210)
              : 1,
          transition: dragging
            ? "none"
            : `transform 0.25s cubic-bezier(0.22, 1, 0.36, 1) ${
                clearingAll ? Math.min(index * 26, 150) : 0
              }ms, opacity 0.22s ease ${
                clearingAll ? Math.min(index * 26, 150) : 0
              }ms`,
        }}
        onTouchStart={(e) => {
          if (e.touches.length !== 1 || exiting) return;
          const t = e.touches[0];
          touchRef.current = { x: t.clientX, y: t.clientY, locked: null, moved: false };
        }}
        onTouchMove={(e) => {
          const st = touchRef.current;
          if (!st || e.touches.length !== 1 || exiting) return;
          const t = e.touches[0];
          const deltaX = t.clientX - st.x;
          const deltaY = t.clientY - st.y;
          if (!st.locked) {
            if (Math.abs(deltaX) > 8 && Math.abs(deltaX) > Math.abs(deltaY) * 1.15) {
              st.locked = "h";
              setDragging(true);
            } else if (Math.abs(deltaY) > 8) {
              st.locked = "v";
            }
          }
          if (st.locked === "h") {
            st.moved = true;
            setDx(deltaX);
          }
        }}
        onTouchEnd={() => {
          const st = touchRef.current;
          touchRef.current = null;
          if (!st || st.locked !== "h") {
            setDragging(false);
            setDx(0);
            return;
          }
          if (Math.abs(dx) >= 64) {
            triggerDismiss(dx < 0 ? -1 : 1);
          } else {
            setDragging(false);
            setDx(0);
          }
        }}
        onTouchCancel={() => {
          touchRef.current = null;
          setDragging(false);
          setDx(0);
        }}
      >
        <button
          type="button"
          className="notifItemMain"
          onClick={() => {
            if (Math.abs(dx) > 6) return;
            onOpen();
          }}
        >
          {isAnnounce ? (
            <span className="notifAnnounceIcon" aria-hidden="true">
              <Megaphone size={13} />
            </span>
          ) : (
            <span className="directoryAvatar notifAvatar">
              <Avatar
                person={
                  item.actor_uid
                    ? {
                        uid: item.actor_uid,
                        display: item.actor_display || item.title,
                        has_avatar: item.actor_has_avatar,
                        avatar_v: item.actor_avatar_v,
                      }
                    : undefined
                }
                name={item.actor_display || item.title}
              />
            </span>
          )}
          <span className="notifBodyCol">
            <span className="row" style={{ gap: 5, flexWrap: "wrap" }}>
              <strong>{item.title}</strong>
              {isAnnounce && (
                <span className={"notifRoleTag " + (item.actor_role || "admin")}>
                  {item.actor_role === "super" ? "Super admin" : "Admin"}
                </span>
              )}
            </span>
            {item.body && (
              <small
                className={
                  isAnnounce ? "notifMsg notifAnnounceBody" : "notifMsg"
                }
              >
                {item.body}
              </small>
            )}
            <small className="notifTime">
              {isAnnounce ? `${item.actor_display || "IUBDC"} · ` : ""}
              {shortAgo(item.created)}
            </small>
          </span>
          {!item.seen && <span className="notifUnreadDot" />}
        </button>
        <button
          type="button"
          className="notifDismissBtn"
          aria-label={"Clear notification " + item.title}
          title="Clear notification"
          onClick={(e) => {
            e.stopPropagation();
            triggerDismiss(1);
          }}
        >
          <X size={13} />
        </button>
      </div>
    </div>
  );
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const out = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) out[i] = rawData.charCodeAt(i);
  return out;
}

function arrayBufferToBase64Url(buf: ArrayBuffer | null) {
  if (!buf) return "";
  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return window
    .btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function NotificationBell({
  myUid,
  initialUnread = 0,
}: {
  myUid: string;
  initialUnread?: number;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<NotifItem[]>([]);
  const [unread, setUnread] = useState(initialUnread);
  const [schedules, setSchedules] = useState<FollowedSchedule[]>([]);
  const [profileUid, setProfileUid] = useState("");
  const [soundOn, setSoundOn] = useState(true);
  const [clearingAll, setClearingAll] = useState(false);
  const [hoverToast, setHoverToast] = useState<NotifItem | null>(null);
  const [pushKey, setPushKey] = useState("");
  const [pushState, setPushState] = useState<
    "checking" | "unsupported" | "ios_browser" | "prompt" | "granted" | "denied"
  >("checking");
  const [pushBusy, setPushBusy] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const knownIdsRef = useRef<Set<string> | null>(null);
  const hoverTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSoundOn(isUiSoundEnabled());
  }, []);

  async function syncPushSubscription(vapidKey: string, interactive: boolean) {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("Notification" in window)
    ) {
      setPushState("unsupported");
      return;
    }
    const isIos =
      /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
    const isStandalone =
      window.matchMedia?.("(display-mode: standalone)")?.matches ||
      (navigator as any).standalone === true;
    if (isIos && !isStandalone) {
      setPushState("ios_browser");
      return;
    }
    if (!("PushManager" in window) || !vapidKey) {
      setPushState("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setPushState("denied");
      return;
    }
    if (Notification.permission !== "granted") {
      if (!interactive) {
        setPushState("prompt");
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPushState(perm === "denied" ? "denied" : "prompt");
        return;
      }
    }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });
    }
    const endpoint = sub.endpoint;
    const p256dh = arrayBufferToBase64Url(sub.getKey("p256dh"));
    const auth = arrayBufferToBase64Url(sub.getKey("auth"));
    if (endpoint && p256dh && auth) {
      await request("club", {
        action: "pushSubscribe",
        endpoint,
        p256dh,
        auth,
      });
      setPushState("granted");
    }
  }

  useEffect(() => {
    let alive = true;
    request("")
      .then((cfg) => {
        if (!alive) return;
        const key = String(cfg?.pushPublicKey || "");
        setPushKey(key);
        void syncPushSubscription(key, false).catch(() => {});
      })
      .catch(() => {
        if (alive) setPushState("unsupported");
      });
    return () => {
      alive = false;
    };
  }, [myUid]);

  async function enablePhoneAlerts() {
    if (!pushKey || pushBusy) return;
    setPushBusy(true);
    try {
      await syncPushSubscription(pushKey, true);
      if (Notification.permission === "granted") playSuccess();
    } catch {
      // ignore permission cancellation
    } finally {
      setPushBusy(false);
    }
  }

  async function disablePhoneAlerts() {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await request("club", {
            action: "pushUnsubscribe",
            endpoint: sub.endpoint,
          }).catch(() => {});
          await sub.unsubscribe().catch(() => {});
        }
      }
      setPushState("prompt");
    } finally {
      setPushBusy(false);
    }
  }

  useEffect(() => {
    setUnread(initialUnread);
    if (initialUnread > 0) void refresh(true);
  }, [initialUnread]);

  function showLiveHover(item: NotifItem) {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    setHoverToast(item);
    hoverTimerRef.current = window.setTimeout(() => {
      setHoverToast((cur) => (cur?.id === item.id ? null : cur));
    }, 6500);
  }

  async function refresh(silent = false) {
    if (!silent) setLoading(true);
    try {
      const res = await request("club", { action: "notifications" });
      const nextList: NotifItem[] = Array.isArray(res.notifications)
        ? res.notifications
        : [];
      if (knownIdsRef.current === null) {
        knownIdsRef.current = new Set(nextList.map((n) => n.id));
      } else {
        const freshUnread = nextList.filter(
          (n) => !n.seen && !knownIdsRef.current!.has(n.id),
        );
        for (const n of nextList) knownIdsRef.current.add(n.id);
        if (freshUnread.length > 0) {
          const gotFollower = freshUnread.some((n) =>
            n.title.toLowerCase().includes("started following you"),
          );
          const notable = freshUnread.filter(
            (n) => !n.title.toLowerCase().startsWith("you are now following"),
          );
          if (gotFollower) {
            playFollowedBy();
          } else if (notable.length > 0) {
            playNotification();
          }
          if (notable.length > 0) {
            const top = notable[0];
            showLiveHover(top);
            if (
              typeof window !== "undefined" &&
              "Notification" in window &&
              Notification.permission === "granted" &&
              "serviceWorker" in navigator &&
              document.visibilityState !== "visible"
            ) {
              navigator.serviceWorker.ready
                .then((reg) =>
                  reg.showNotification(top.title, {
                    body: top.body || "",
                    icon: "/icons/icon-192.png",
                    badge: "/icons/icon-192.png",
                    tag: "notif-" + top.id,
                    data: {
                      url: top.kind === "announcement" ? "/profile" : "/debaters",
                    },
                  }),
                )
                .catch(() => {});
            }
          }
        }
      }
      setItems(nextList);
      setUnread(Number(res.unread || 0));
      setSchedules(
        Array.isArray(res.followedSchedules) ? res.followedSchedules : [],
      );
    } catch {
      // ignore transient network errors
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    const initTimer = window.setTimeout(
      () => void refresh(true),
      400 + Math.floor(Math.random() * 800),
    );
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh(true);
    }, 12000 + Math.floor(Math.random() * 4000));
    const onCustomRefresh = () => void refresh(true);
    const onFocusOrVis = () => {
      if (document.visibilityState === "visible") void refresh(true);
    };
    window.addEventListener("iubdc:notifications", onCustomRefresh);
    window.addEventListener("focus", onFocusOrVis);
    document.addEventListener("visibilitychange", onFocusOrVis);
    return () => {
      clearTimeout(initTimer);
      clearInterval(id);
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
      window.removeEventListener("iubdc:notifications", onCustomRefresh);
      window.removeEventListener("focus", onFocusOrVis);
      document.removeEventListener("visibilitychange", onFocusOrVis);
    };
  }, [myUid]);

  useEffect(() => {
    if (!open) return;
    void refresh(items.length > 0);
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const todayAlerts = useMemo(() => {
    const now = new Date();
    const today = LOCAL_WEEKDAYS[now.getDay()];
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes(),
    ).padStart(2, "0")}`;
    return schedules
      .map((f) => {
        const todaySlots = (f.availability || []).filter((s) => s.day === today);
        if (!todaySlots.length) return null;
        const freeNow = todaySlots.some((s) => hhmm >= s.from && hhmm <= s.to);
        return { ...f, todaySlots, freeNow };
      })
      .filter(Boolean) as (FollowedSchedule & {
      todaySlots: AvailabilitySlot[];
      freeNow: boolean;
    })[];
  }, [schedules, open]);

  async function markRead(id?: string) {
    try {
      const res = await request("club", {
        action: "markNotificationsRead",
        ...(id ? { id } : {}),
      });
      setUnread(Number(res.unread || 0));
      setItems((prev) =>
        prev.map((n) => (!id || n.id === id ? { ...n, seen: true } : n)),
      );
    } catch {
      // ignore
    }
  }

  async function clearOne(id: string) {
    setItems((prev) => {
      const target = prev.find((n) => n.id === id);
      if (target && !target.seen) setUnread((u) => Math.max(0, u - 1));
      return prev.filter((n) => n.id !== id);
    });
    try {
      const res = await request("club", { action: "clearNotifications", id });
      setUnread(Number(res.unread || 0));
    } catch {
      void refresh(true);
    }
  }

  const clearTimerRef = useRef<number | undefined>(undefined);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimeout(clearTimerRef.current);
    };
  }, []);

  function clearAll() {
    if (!items.length || clearingAll) return;
    playClearAll();
    setClearingAll(true);
    clearTimeout(clearTimerRef.current);
    clearTimerRef.current = window.setTimeout(async () => {
      if (!mountedRef.current) return;
      setItems([]);
      setUnread(0);
      setClearingAll(false);
      try {
        await request("club", { action: "clearNotifications" });
      } catch {
        if (mountedRef.current) void refresh(true);
      }
    }, 280);
  }

  return (
    <div className="notifWrap" ref={wrapRef}>
      <button
        type="button"
        className="notifBtn"
        aria-label={
          unread > 0
            ? `Notifications (${unread} unread)`
            : "Availability notifications"
        }
        aria-expanded={open}
        onClick={() => {
          playBellOpen();
          setOpen((v) => !v);
        }}
      >
        <Bell size={18} />
        {unread > 0 ? (
          <span className="notifBadge">{unread > 9 ? "9+" : unread}</span>
        ) : todayAlerts.length > 0 ? (
          <span
            className="notifDot"
            title={`${todayAlerts.length} followed debater(s) free today`}
          />
        ) : null}
      </button>

      {open && (
        <div
          className="notifPopover"
          role="dialog"
          aria-label="Notifications"
        >
          <div className="notifHeader">
            <div className="notifHeaderTitle">
              <strong>Notifications</strong>
              {items.length > 0 && (
                <span className="notifCountTag">{items.length}</span>
              )}
            </div>
            <div className="notifHeaderControls">
              {unread > 0 && (
                <button
                  type="button"
                  className="icon notifMiniIcon"
                  aria-label="Mark all read"
                  title="Mark all as read"
                  onClick={() => {
                    playClick();
                    void markRead();
                  }}
                >
                  <CheckCheck size={14} />
                </button>
              )}
              {items.length > 0 && (
                <button
                  type="button"
                  className="plain notifHeaderAct clear"
                  title="Clear all notifications"
                  disabled={clearingAll}
                  onClick={clearAll}
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                className="icon notifMiniIcon"
                aria-label={soundOn ? "Mute ASMR UI sounds" : "Enable ASMR UI sounds"}
                title={soundOn ? "ASMR UI sounds: On (click to mute)" : "ASMR UI sounds: Off (click to enable)"}
                onClick={() => {
                  const next = !soundOn;
                  setUiSoundEnabled(next);
                  setSoundOn(next);
                  if (next) playClick();
                }}
              >
                {soundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
              </button>
              <button
                type="button"
                className="icon notifMiniIcon"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {pushState === "prompt" && pushKey && (
            <div className="notifPushBar">
              <span>
                <BellRing size={13} /> Phone pop-up alerts
              </span>
              <button
                type="button"
                className="notifPushBtn"
                disabled={pushBusy}
                onClick={enablePhoneAlerts}
              >
                {pushBusy ? "Enabling…" : "Enable"}
              </button>
            </div>
          )}
          {pushState === "granted" && (
            <div className="notifPushBar">
              <span>
                <BellRing size={13} /> Phone alerts active
              </span>
              <button
                type="button"
                className="notifPushBtn on"
                disabled={pushBusy}
                onClick={disablePhoneAlerts}
              >
                Turn off
              </button>
            </div>
          )}
          {pushState === "ios_browser" && (
            <div className="notifPushBar">
              <span>
                <BellRing size={13} /> Add to Home Screen for iPhone lock-screen alerts
              </span>
            </div>
          )}
          {pushState === "denied" && (
            <div className="notifPushBar">
              <span>
                <BellRing size={13} /> Alerts blocked in browser settings
              </span>
            </div>
          )}

          {items.length > 0 && (
            <div className="notifSwipeHint" aria-hidden="true">
              Swipe aside to clear · tap to view
            </div>
          )}

          {todayAlerts.length > 0 && (
            <div className="notifSection">
              <small className="notifSectionLabel">
                <Clock3 size={11} /> Free today
              </small>
              {todayAlerts.map((f) => (
                <button
                  key={f.uid}
                  type="button"
                  className="notifTodayRow"
                  onClick={() => {
                    setOpen(false);
                    setProfileUid(f.uid);
                  }}
                >
                  <span className="directoryAvatar notifAvatar">
                    <Avatar person={f} name={f.display} />
                  </span>
                  <span className="notifBodyCol">
                    <span className="row" style={{ gap: 5, flexWrap: "wrap" }}>
                      <strong>{f.display}</strong>
                      <span
                        className={
                          f.freeNow ? "freeNowPill now" : "freeNowPill"
                        }
                      >
                        {f.freeNow ? "Free now" : "Free today"}
                      </span>
                    </span>
                    <small>
                      {f.todaySlots
                        .map(
                          (sl) =>
                            `${fmt12Time(sl.from)}–${fmt12Time(sl.to)}${sl.note ? ` · ${sl.note}` : ""}`,
                        )
                        .join(" · ")}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          )}

          {(() => {
            const announcements = items.filter((n) => n.kind === "announcement");
            const alerts = items.filter((n) => n.kind !== "announcement");
            return (
              <>
                {announcements.length > 0 && (
                  <div className="notifSection notifAnnounceSection">
                    <small className="notifSectionLabel announce">
                      <Megaphone size={11} /> Club Announcements
                    </small>
                    <div className="notifList">
                      {announcements.map((n, idx) => (
                        <SwipeableNotifItem
                          key={n.id}
                          item={n}
                          index={idx}
                          clearingAll={clearingAll}
                          onOpen={() => {
                            if (!n.seen) void markRead(n.id);
                          }}
                          onClear={clearOne}
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div className="notifSection">
                  <small className="notifSectionLabel">
                    <Users size={11} /> Alerts
                  </small>
                  {loading && items.length === 0 ? (
                    <p className="notifEmpty">Loading…</p>
                  ) : alerts.length === 0 ? (
                    <div className="notifEmpty">
                      <p>
                        {announcements.length > 0
                          ? "All caught up on alerts."
                          : "No notifications."}
                      </p>
                      <small>
                        Follow debaters to receive alerts when they share free
                        times or follow you.
                      </small>
                      <a
                        href="/debaters"
                        className="notifProfileLink"
                        onClick={() => setOpen(false)}
                      >
                        Browse fellow debaters →
                      </a>
                    </div>
                  ) : (
                    <div className="notifList">
                      {alerts.map((n, idx) => (
                        <SwipeableNotifItem
                          key={n.id}
                          item={n}
                          index={announcements.length + idx}
                          clearingAll={clearingAll}
                          onOpen={() => {
                            if (!n.seen) void markRead(n.id);
                            if (n.actor_uid) {
                              setOpen(false);
                              setProfileUid(n.actor_uid);
                            }
                          }}
                          onClear={clearOne}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {hoverToast && (
        <div
          className="liveHoverToast"
          role="status"
          aria-live="polite"
        >
          <button
            type="button"
            className="liveHoverToastMain"
            onClick={() => {
              const target = hoverToast;
              setHoverToast(null);
              if (!target.seen) void markRead(target.id);
              if (target.kind !== "announcement" && target.actor_uid) {
                setProfileUid(target.actor_uid);
              } else {
                setOpen(true);
              }
            }}
          >
            {hoverToast.kind === "announcement" ? (
              <span className="notifAnnounceIcon" aria-hidden="true">
                <Megaphone size={14} />
              </span>
            ) : (
              <span className="directoryAvatar notifAvatar">
                <Avatar
                  person={
                    hoverToast.actor_uid
                      ? {
                          uid: hoverToast.actor_uid,
                          display: hoverToast.actor_display || hoverToast.title,
                          has_avatar: hoverToast.actor_has_avatar,
                          avatar_v: hoverToast.actor_avatar_v,
                        }
                      : undefined
                  }
                  name={hoverToast.actor_display || hoverToast.title}
                />
              </span>
            )}
            <span className="liveHoverToastBody">
              <small className="liveHoverKicker">
                {hoverToast.kind === "announcement"
                  ? "Club Announcement"
                  : "Live Notification"}
              </small>
              <strong>{hoverToast.title}</strong>
              {hoverToast.body && <span>{hoverToast.body}</span>}
            </span>
          </button>
          <button
            type="button"
            className="liveHoverToastClose"
            aria-label="Dismiss notification"
            onClick={() => setHoverToast(null)}
          >
            <X size={13} />
          </button>
        </div>
      )}

      {profileUid && (
        <MemberProfileModal
          uid={profileUid}
          myUid={myUid}
          onClose={() => setProfileUid("")}
          onFollow={async (targetUid, follow) => {
            await request("club", { action: "follow", targetUid, follow });
            void refresh(true);
          }}
        />
      )}
    </div>
  );
}

type MemberProfileResponse = {
  profile: {
    uid: string;
    display: string;
    handle: string;
    club: string;
    bio: string;
    preferred: number;
    role: string;
    availability: AvailabilitySlot[];
    has_avatar?: boolean;
    avatar_v?: number;
    online: boolean;
    followers_count: number;
    following_count: number;
    is_following: boolean;
  };
  record: {
    sessionsJoined: number;
    debated: number;
    judged: number;
    wins: number;
    losses: number;
    recent: MyDebateEntry[];
  };
  analytics: {
    email: string;
    created: string;
    last_login: string | null;
    logins: number;
    reset_requested: boolean;
    hosted_rounds: number;
    active_rooms: number;
    briefs_created: number;
    active_devices: number;
    winRate: number | null;
    avgScore: number | null;
    tournaments: {
      id: string;
      title: string;
      stage: string;
      format: number;
      starts: number;
      team: string;
    }[];
  } | null;
};

export function MemberProfileModal({
  uid,
  myUid,
  onClose,
  onFollow,
}: {
  uid: string;
  myUid?: string;
  onClose: () => void;
  onFollow?: (targetUid: string, follow: boolean) => Promise<boolean | void>;
}) {
  const [data, setData] = useState<MemberProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [followBusy, setFollowBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setErr("");
    setData(null);
    request("club", { action: "memberProfile", uid })
      .then((res) => {
        if (alive) setData(res as MemberProfileResponse);
      })
      .catch((e) => {
        if (alive) setErr(e instanceof Error ? e.message : "Could not load profile.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [uid]);

  async function handleFollowToggle() {
    if (!data || !onFollow || followBusy) return;
    const next = !data.profile.is_following;
    if (next) playFollow();
    else playUnfollow();
    setFollowBusy(true);
    try {
      const ok = await onFollow(data.profile.uid, next);
      if (ok === false) return;
      setData((prev) =>
        prev
          ? {
              ...prev,
              profile: {
                ...prev.profile,
                is_following: next,
                followers_count: Math.max(
                  0,
                  prev.profile.followers_count + (next ? 1 : -1),
                ),
              },
            }
          : prev,
      );
    } finally {
      setFollowBusy(false);
    }
  }

  return (
    <dialog
      className="profileModal"
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="profileModalInner fields">
        <div className="row spread profileModalHead">
          <strong className="profileModalKicker">
            {data?.analytics ? (
              <>
                <BarChart3 size={16} /> Member Profile &amp; Super Admin Analytics
              </>
            ) : (
              <>
                <UserRound size={16} /> Debater Profile
              </>
            )}
          </strong>
          <button
            type="button"
            className="icon"
            aria-label="Close profile"
            onClick={onClose}
          >
            <X />
          </button>
        </div>

        {loading && (
          <div className="profileModalState">Loading member profile…</div>
        )}
        {err && (
          <p role="alert" className="feedback">
            {err}
          </p>
        )}

        {data && (
          <>
            <div className="profileModalHero">
              <div className="row" style={{ gap: 14, minWidth: 0 }}>
                <span className="monogram profileModalAvatar">
                  <Avatar person={data.profile} name={data.profile.display} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <h2 style={{ margin: 0 }}>{data.profile.display}</h2>
                    {data.profile.online && (
                      <span className="onlinePill">
                        <span className="speakDot" /> Online
                      </span>
                    )}
                    <span className={"rolePill " + data.profile.role}>
                      {data.profile.role === "super"
                        ? "Super admin"
                        : data.profile.role === "admin"
                          ? "Admin"
                          : "Debater"}
                    </span>
                  </div>
                  <small style={{ display: "block", marginTop: 4 }}>
                    @{data.profile.handle} · {data.profile.club || "IUBDC"} ·{" "}
                    {formats[data.profile.preferred]}
                  </small>
                  <small style={{ display: "block", marginTop: 2, color: "#51645d" }}>
                    <strong>{data.profile.followers_count}</strong> follower
                    {data.profile.followers_count === 1 ? "" : "s"} ·{" "}
                    <strong>{data.profile.following_count}</strong> following
                  </small>
                </div>
              </div>
              {myUid && data.profile.uid !== myUid && onFollow && (
                <button
                  type="button"
                  className={data.profile.is_following ? "plain" : "greenBtn"}
                  disabled={followBusy}
                  onClick={() => void handleFollowToggle()}
                >
                  {data.profile.is_following ? "Following" : "Follow"}
                </button>
              )}
            </div>

            {data.profile.bio && (
              <p className="profileModalBio">{data.profile.bio}</p>
            )}

            <div className="profileModalSection">
              <h4>
                <Clock3 size={15} /> Free &amp; Available Times
              </h4>
              {data.profile.availability && data.profile.availability.length > 0 ? (
                <div className="availList">
                  {data.profile.availability.map((sl, idx) => (
                    <span key={idx} className="availTag">
                      <Clock3 size={11} />
                      <strong>{sl.day}</strong> {fmt12Time(sl.from)}–
                      {fmt12Time(sl.to)}
                      {sl.note ? ` · ${sl.note}` : ""}
                    </span>
                  ))}
                </div>
              ) : (
                <small style={{ color: "#64748b" }}>
                  No free schedule posted yet.
                </small>
              )}
            </div>

            <div className="profileModalSection">
              <h4>
                <Trophy size={15} /> Debate Record
              </h4>
              <div className="analyticsGrid">
                {[
                  ["Sessions joined", data.record.sessionsJoined],
                  ["Debated", data.record.debated],
                  ["Judged", data.record.judged],
                  ["Wins", data.record.wins],
                  ["Losses", data.record.losses],
                ].map(([label, val]) => (
                  <div key={String(label)} className="analyticsStat">
                    <strong>{val}</strong>
                    <small>{label}</small>
                  </div>
                ))}
              </div>
            </div>

            {data.analytics && (
              <div className="profileModalSection analyticsSection">
                <div className="row spread">
                  <h4>
                    <BarChart3 size={15} /> Super Admin Overall Analytics
                  </h4>
                  {data.analytics.reset_requested && (
                    <span className="outcomePill lost">
                      Password reset requested
                    </span>
                  )}
                </div>
                <div className="analyticsGrid">
                  <div className="analyticsStat">
                    <strong>{data.analytics.logins}</strong>
                    <small>Total sign-ins</small>
                  </div>
                  <div className="analyticsStat">
                    <strong>{data.analytics.active_devices}</strong>
                    <small>Active sessions</small>
                  </div>
                  <div className="analyticsStat">
                    <strong>{data.analytics.hosted_rounds}</strong>
                    <small>Hosted rounds</small>
                  </div>
                  <div className="analyticsStat">
                    <strong>{data.analytics.active_rooms}</strong>
                    <small>Live rooms</small>
                  </div>
                  <div className="analyticsStat">
                    <strong>{data.analytics.briefs_created}</strong>
                    <small>Research briefs</small>
                  </div>
                  <div className="analyticsStat">
                    <strong>
                      {data.analytics.winRate !== null
                        ? `${data.analytics.winRate}%`
                        : "—"}
                    </strong>
                    <small>Win rate</small>
                  </div>
                  <div className="analyticsStat">
                    <strong>
                      {data.analytics.avgScore !== null
                        ? `${data.analytics.avgScore}`
                        : "—"}
                    </strong>
                    <small>Avg score</small>
                  </div>
                  <div className="analyticsStat">
                    <strong>{data.analytics.tournaments.length}</strong>
                    <small>Tournaments</small>
                  </div>
                </div>
                <div className="analyticsMeta">
                  <div>
                    <small>Email</small>
                    <span>{data.analytics.email || "Not set"}</span>
                  </div>
                  <div>
                    <small>Joined</small>
                    <span>
                      {data.analytics.created
                        ? new Date(data.analytics.created).toLocaleDateString()
                        : "—"}
                    </span>
                  </div>
                  <div>
                    <small>Last sign-in</small>
                    <span>
                      {data.analytics.last_login
                        ? new Date(data.analytics.last_login).toLocaleString()
                        : "Never"}
                    </span>
                  </div>
                </div>

                {data.analytics.tournaments.length > 0 && (
                  <div className="fields" style={{ marginTop: 10 }}>
                    <small style={{ fontWeight: 650 }}>
                      <CalendarDays size={13} style={{ verticalAlign: -2, marginRight: 5 }} />
                      Tournament registrations ({data.analytics.tournaments.length})
                    </small>
                    <div className="analyticsList">
                      {data.analytics.tournaments.map((t) => (
                        <div key={t.id} className="row spread analyticsListRow">
                          <div>
                            <strong>{t.title}</strong>
                            <small>
                              Team: {t.team} · {formats[t.format]} ·{" "}
                              {new Date(Number(t.starts)).toLocaleDateString()}
                            </small>
                          </div>
                          <span className="roomBadge">{t.stage}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="profileModalSection">
              <h4>
                <Gavel size={15} /> Recent Debate &amp; Judging History (
                {data.record.recent.length})
              </h4>
              {data.record.recent.length === 0 ? (
                <small style={{ color: "#64748b" }}>
                  No recorded debates or judging sessions yet.
                </small>
              ) : (
                <div className="fields" style={{ gap: 10 }}>
                  {data.record.recent.slice(0, 12).map((r) => (
                    <article key={r.id} className="recordCard">
                      <div className="row spread" style={{ flexWrap: "wrap", gap: 6 }}>
                        <small>
                          {new Date(r.created).toLocaleDateString()} ·{" "}
                          {formats[r.format]} ·{" "}
                          {r.role === "judge"
                            ? "Judged"
                            : `${r.team}${r.roles.length ? ` (${r.roles.join(", ")})` : ""}`}
                        </small>
                        <div className="row" style={{ gap: 6 }}>
                          {r.myScore !== null && (
                            <span className="roomBadge">{r.myScore} pts</span>
                          )}
                          <span className={"outcomePill " + r.outcome}>
                            {r.outcome === "won"
                              ? "Won"
                              : r.outcome === "lost"
                                ? "Lost"
                                : r.outcome === "judged"
                                  ? "Judged"
                                  : "Completed"}
                          </span>
                        </div>
                      </div>
                      <h4 style={{ margin: 0 }}>{r.motion}</h4>
                      {r.teamFeedback && (
                        <div className="judgeReasonCard">
                          <small>Team feedback ({r.judgeName})</small>
                          <p>{r.teamFeedback}</p>
                        </div>
                      )}
                      {r.judgeReason && (
                        <div className="judgeReasonCard">
                          <small>Judge remarks ({r.judgeName})</small>
                          <p>{r.judgeReason}</p>
                        </div>
                      )}
                      {r.ballot && (
                        <details>
                          <summary>View full scorecard</summary>
                          <Scores format={r.format} ballot={r.ballot} />
                        </details>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

export function Directory({ club, send }: { club: Club; send: Send }) {
  const [term, filter] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "member" | "admin" | "super">("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "online" | "signedIn" | "never" | "reset" | "noEmail"
  >("all");
  const [sortBy, setSortBy] = useState<
    "newest" | "logins" | "lastLogin" | "name" | "hosted"
  >("newest");
  const [page, setPage] = useState(1);
  const [profileUid, setProfileUid] = useState("");
  const PAGE_SIZE = 25;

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

  useEffect(() => {
    setPage(1);
  }, [term, roleFilter, statusFilter, sortBy]);

  const filteredMembers = useMemo(() => {
    const q = term.trim().toLowerCase();
    const list = members.filter((p) => {
      if (roleFilter !== "all" && p.role !== roleFilter) return false;
      if (statusFilter === "online" && !p.online) return false;
      if (statusFilter === "signedIn" && !(p.logins > 0)) return false;
      if (statusFilter === "never" && p.logins > 0) return false;
      if (statusFilter === "reset" && !p.reset_requested) return false;
      if (statusFilter === "noEmail" && p.email) return false;
      if (
        q &&
        ![p.handle, p.display, p.email || "", p.club]
          .join(" ")
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === "logins") return (b.logins || 0) - (a.logins || 0);
      if (sortBy === "hosted") return (b.hosted || 0) - (a.hosted || 0);
      if (sortBy === "name") return a.display.localeCompare(b.display);
      if (sortBy === "lastLogin") {
        const ta = a.last_login ? new Date(a.last_login).getTime() : 0;
        const tb = b.last_login ? new Date(b.last_login).getTime() : 0;
        return tb - ta;
      }
      // newest joined (default)
      const ca = a.created ? new Date(a.created).getTime() : 0;
      const cb = b.created ? new Date(b.created).getTime() : 0;
      return cb - ca;
    });
    return sorted;
  }, [members, term, roleFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageMembers = filteredMembers.slice(startIdx, startIdx + PAGE_SIZE);
  const hasActiveFilters =
    !!term.trim() || roleFilter !== "all" || statusFilter !== "all" || sortBy !== "newest";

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

      <div className="dirFilters" role="region" aria-label="Filter members">
        <div className="searchbox dirSearch">
          <Search />
          <input
            type="search"
            value={term}
            aria-label="Find members"
            placeholder="Search name, @username, email or club…"
            onChange={(e) => filter(e.target.value)}
          />
        </div>
        <select
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as any)}
        >
          <option value="all">All roles ({members.length})</option>
          <option value="member">
            Debaters ({members.filter((m) => m.role === "member").length})
          </option>
          <option value="admin">
            Admins ({members.filter((m) => m.role === "admin").length})
          </option>
          <option value="super">Super admin</option>
        </select>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
        >
          <option value="all">All statuses</option>
          <option value="online">Online now</option>
          <option value="signedIn">Signed in before</option>
          <option value="never">Never signed in</option>
          <option value="reset">Password reset requested</option>
          <option value="noEmail">Missing email</option>
        </select>
        <select
          aria-label="Sort members"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
        >
          <option value="newest">Sort: Newest joined</option>
          <option value="logins">Sort: Most sign-ins</option>
          <option value="lastLogin">Sort: Recent sign-in</option>
          <option value="hosted">Sort: Most hosted</option>
          <option value="name">Sort: Name (A–Z)</option>
        </select>
        {hasActiveFilters && (
          <button
            type="button"
            className="plain"
            onClick={() => {
              filter("");
              setRoleFilter("all");
              setStatusFilter("all");
              setSortBy("newest");
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="row spread dirSummaryBar">
        <small style={{ margin: 0 }}>
          {filteredMembers.length === 0
            ? "No members match the current filters."
            : `Showing ${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, filteredMembers.length)} of ${filteredMembers.length} member${filteredMembers.length === 1 ? "" : "s"}`}
          {filteredMembers.length !== members.length
            ? ` (filtered from ${members.length})`
            : ""}
          {" · Click any member to inspect full analytics."}
        </small>
      </div>

      <div className="dirTableWrap">
        <table className="dirTable">
          <thead>
            <tr>
              <th>Member</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status / Last sign-in</th>
              <th>Activity</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {pageMembers.length === 0 ? (
              <tr>
                <td colSpan={6} className="dirEmptyCell">
                  No members match your filter criteria.
                </td>
              </tr>
            ) : (
              pageMembers.map((p) => (
                <DirectoryTableRow
                  key={p.uid}
                  p={p}
                  root={root}
                  edit={edit}
                  setEdit={set}
                  editError={editError}
                  setEditError={setEditError}
                  resetUid={resetUid}
                  setResetUid={setResetUid}
                  onViewProfile={() => setProfileUid(p.uid)}
                  send={send}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="row spread dirPager">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft size={15} /> Previous
          </button>
          <small style={{ margin: 0 }}>
            Page {safePage} of {totalPages}
          </small>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next <ChevronRight size={15} />
          </button>
        </div>
      )}

      {profileUid && (
        <MemberProfileModal
          uid={profileUid}
          myUid={club.me.uid}
          onClose={() => setProfileUid("")}
          onFollow={(targetUid, follow) =>
            send({ action: "follow", targetUid, follow })
          }
        />
      )}
    </section>
  );
}

function DirectoryTableRow({
  p,
  root,
  edit,
  setEdit,
  editError,
  setEditError,
  resetUid,
  setResetUid,
  onViewProfile,
  send,
}: {
  p: Club["me"];
  root: boolean;
  edit: string;
  setEdit: (v: string) => void;
  editError: string;
  setEditError: (v: string) => void;
  resetUid: string;
  setResetUid: (v: string) => void;
  onViewProfile: () => void;
  send: Send;
}) {
  return (
    <>
      <tr className={p.reset_requested ? "dirRowWarn" : ""}>
        <td>
          <button
            type="button"
            className="dirNameBtn"
            onClick={onViewProfile}
            title={`Open ${p.display}'s full analytics`}
          >
            <span className="directoryAvatar">
              <Avatar person={p} name={p.display} />
            </span>
            <span className="dirNameText">
              <strong>
                {p.display}
                {p.online && (
                  <span
                    className="speakDot"
                    title="Online now"
                    style={{ marginLeft: 6 }}
                  />
                )}
              </strong>
              <small>
                @{p.handle} · {p.club || "Independent"}
              </small>
              {p.reset_requested && (
                <small className="danger">Password reset requested</small>
              )}
            </span>
          </button>
        </td>
        <td className="dirEmailCell">{p.email || <span className="dirMuted">—</span>}</td>
        <td>
          <span className={"rolePill " + p.role}>
            {p.role === "super"
              ? "Super admin"
              : p.role === "admin"
                ? "Admin"
                : "Debater"}
          </span>
        </td>
        <td>
          <div className="dirStatusCell">
            {p.online ? (
              <span className="onlinePill">
                <span className="speakDot" /> Active
              </span>
            ) : (
              <span>
                {p.last_login
                  ? new Date(p.last_login).toLocaleDateString()
                  : "Never"}
              </span>
            )}
            {p.last_login && (
              <small>{new Date(p.last_login).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small>
            )}
          </div>
        </td>
        <td>
          <div className="dirActivityCell">
            <strong>{p.logins}</strong> sign-ins
            <small>{p.hosted} hosted</small>
          </div>
        </td>
        <td>
          <div className="dirActionsCell">
            <button
              type="button"
              className="dirAnalyticsBtn"
              onClick={onViewProfile}
              title="View full analytics"
            >
              <Eye size={13} /> Analytics
            </button>
            {p.role !== "super" && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditError("");
                    setEdit(edit === p.uid ? "" : p.uid);
                  }}
                >
                  Edit
                </button>
                <span className="dirActDivider" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() =>
                    setResetUid(resetUid === p.uid ? "" : p.uid)
                  }
                >
                  Reset pw
                </button>
                {root && (
                  <>
                    <button
                      type="button"
                      className="dirRoleBtn"
                      onClick={() => {
                        const promote = p.role !== "admin";
                        if (
                          confirm(
                            promote
                              ? `Grant Admin permissions to @${p.handle}? They will be able to post club announcements, create tournaments, and moderate debate rooms.`
                              : `Change @${p.handle} back to a regular Debater?`,
                          )
                        ) {
                          send({
                            action: "role",
                            uid: p.uid,
                            admin: promote,
                          });
                        }
                      }}
                    >
                      {p.role === "admin" ? "Make debater" : "Make admin"}
                    </button>
                    <span className="dirActDivider" aria-hidden="true" />
                    <button
                      type="button"
                      className="danger dirDeleteBtn"
                      aria-label={"Delete " + p.handle}
                      title="Permanently delete this member account"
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
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </td>
      </tr>
      {edit === p.uid && (
        <tr className="dirExpandRow">
          <td colSpan={6}>
            <form
              className="row dirInlineForm"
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
                setEdit("");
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
              <button className="greenBtn">Save</button>
              <button type="button" onClick={() => setEdit("")}>
                Cancel
              </button>
              {editError && (
                <small className="danger" role="alert">
                  {editError}
                </small>
              )}
            </form>
          </td>
        </tr>
      )}
      {resetUid === p.uid && (
        <tr className="dirExpandRow">
          <td colSpan={6}>
            <form
              className="row dirInlineForm"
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
              <button type="button" onClick={() => setResetUid("")}>
                Cancel
              </button>
            </form>
          </td>
        </tr>
      )}
    </>
  );
}
export function BallotForm({
  format,
  speakers = [],
  onSave,
}: {
  format: number;
  speakers?: Array<{ slot: number; role: string; team: string; name: string }>;
  onSave: (value: Ballot) => void | Promise<void>;
}) {
  const [metric, set] = useState<Metric>(
    format === 2 ? "bp" : format === 1 ? "ap" : "checklist",
  );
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
  const [speakerInputs, setSpeakerInputs] = useState<Record<number, string>>({});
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
          const speakerScores = speakers
            .map((sp) => {
              const raw = (speakerInputs[sp.slot] || "").trim();
              if (!raw) return null;
              return {
                slot: sp.slot,
                role: sp.role,
                name: sp.name,
                team: sp.team,
                score: Number(raw),
              };
            })
            .filter(Boolean);
          let payload: any;
          if (metric === "checklist") {
            payload = {
              metric: "checklist",
              checked,
              bonuses,
              teamFeedback,
              speakerScores,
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
              speakerScores,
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
              speakerScores,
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
          {format === 2 && (
            <option value="bp">BP placement (1st – 4th · 3/2/1/0 pts)</option>
          )}
          {format !== 2 && (
            <option value="ap">AP Standard (Matter 40 / Manner 40 / Method 20)</option>
          )}
          <option value="checklist">Standardized checklist (tick to score)</option>
          <option value="custom">Custom judge rubric (your own criteria)</option>
          {format !== 2 && (
            <option value="manual">Manual total (0 – 100 pts)</option>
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
              ? "Rank all four teams independently (1st = 3 pts, 2nd = 2 pts, 3rd = 1 pt, 4th = 0 pts). Both Gov teams or both Opp teams may occupy 1st & 2nd."
              : metric === "ap"
                ? "Score Matter (arguments, reasoning, rebuttal, POIs · /40), Manner (delivery, clarity, persuasion · /40), and Method (structure, timing, role fulfilment · /20)."
                : metric === "schools"
                  ? "Weigh Content, Style and Strategy for each bench."
                  : "Award each bench up to 100 points."}
          </small>
          {teams.map((team, i) => (
            <fieldset key={team + metric} className="rubricBox">
              <legend>{team}</legend>
              <div className="row">
                {metric === "bp" ? (
                  <label style={{ flex: 1 }}>
                    Placement (1st–4th)
                    <select name={i + "-0"} defaultValue={String(i + 1)} required>
                      <option value="1">1st Place (3 pts)</option>
                      <option value="2">2nd Place (2 pts)</option>
                      <option value="3">3rd Place (1 pt)</option>
                      <option value="4">4th Place (0 pts)</option>
                    </select>
                  </label>
                ) : (
                  rubric.labels.map((label, k) => (
                    <label key={k}>
                      {label} / {rubric.caps[k]}
                      <input
                        name={i + "-" + k}
                        type="number"
                        step={1}
                        required
                        min={0}
                        max={rubric.caps[k]}
                      />
                    </label>
                  ))
                )}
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

      {speakers.length > 0 && (
        <details className="speakerScoresBox">
          <summary>
            Optional: Individual speaker scores ({format === 1 ? "50–100 · Reply 25–50" : "50–100"})
          </summary>
          <small>
            Team rank and individual speaker scores are independent — fill any
            or all speakers you wish to record.
          </small>
          <div className="speakerScoresGrid">
            {speakers.map((sp) => {
              const isReply = format === 1 && sp.slot >= 6;
              return (
                <label key={sp.slot} className="speakerScoreField">
                  <span>
                    <strong>{sp.role}</strong>
                    <small>{sp.name}</small>
                  </span>
                  <input
                    type="number"
                    step={0.5}
                    min={isReply ? 25 : 50}
                    max={isReply ? 50 : 100}
                    placeholder={isReply ? "25–50" : "50–100"}
                    value={speakerInputs[sp.slot] || ""}
                    onChange={(e) =>
                      setSpeakerInputs((prev) => ({
                        ...prev,
                        [sp.slot]: e.target.value,
                      }))
                    }
                  />
                </label>
              );
            })}
          </div>
        </details>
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
      {teamsFor(f).map((team, i) => {
        const bpRank = b.metric === "bp" ? Number(b.marks[i]?.[0] || 0) : 0;
        const ord =
          bpRank === 1 ? "1st" : bpRank === 2 ? "2nd" : bpRank === 3 ? "3rd" : bpRank === 4 ? "4th" : "";
        return (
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
                ) : b.metric === "bp" && ord ? (
                  <small>{ord} place</small>
                ) : b.metric !== "checklist" ? (
                  <small>
                    {m.labels.map((l, k) => l + " " + (b.marks[i]?.[k] ?? 0)).join(" · ")}
                  </small>
                ) : null}
              </div>
              <b>
                {b.metric === "bp" && ord ? `${ord} · ` : ""}
                {b.totals[i]} pts
              </b>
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
        );
      })}
      {b.speakerScores && b.speakerScores.length > 0 && (
        <div className="speakerScoresSummary">
          <small>Individual speaker scores</small>
          <div className="speakerScoreRows">
            {b.speakerScores.map((sp) => (
              <div key={sp.slot} className="row spread line">
                <span>
                  <strong>{sp.name}</strong> <small>· {sp.role}</small>
                </span>
                <b>{sp.score}</b>
              </div>
            ))}
          </div>
        </div>
      )}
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
  team?: number;
  teamKey?: string;
  teamCode?: string;
  teamName?: string;
  takenByUid: string;
  takenByName: string;
};
type RoomTeamSummary = {
  id: number;
  key: "gov" | "opp" | "og" | "oo" | "cg" | "co";
  code: string;
  name: string;
  bench: 0 | 1;
  benchName: string;
  open_count: number;
  open: boolean;
  slots: RoomSlot[];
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
  teams?: RoomTeamSummary[];
  gov_open: boolean;
  opp_open: boolean;
  judge_open: boolean;
  stage: string;
  phase?: string;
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
  my_locked_side?: number;
  my_locked_team?: number;
  locked_room_id?: string | null;
  locked_room_motion?: string;
};
const media = (id: string, kind: string, turn: number) =>
  "/api?task=archive&id=" + id + "&kind=" + kind + "&turn=" + turn;
export function Sessions({ club }: { club?: Club }) {
  const [data, set] = useState<Session[]>([]),
    [rooms, setRooms] = useState<RoomListing[]>([]),
    [selectedSlots, setSelectedSlots] = useState<Record<string, number>>({}),
    [selectedBpTeams, setSelectedBpTeams] = useState<Record<string, string>>(
      {},
    ),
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
        ? window.setInterval(() => {
            if (document.visibilityState === "visible") void load(true);
          }, 9000 + Math.floor(Math.random() * 2000))
        : undefined;
    const onVis = () => {
      if (document.visibilityState === "visible" && !id && page === 0) {
        void load(true);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      clearTimeout(h);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [query, page, id, version]);
  async function joinRoom(
    roomId: string,
    role: "gov" | "opp" | "og" | "oo" | "cg" | "co" | "judge" | "admin",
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
        playSuccess();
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
                  <strong>You have an open debate room you created</strong>
                  <p>
                    Close “{lockInfo.locked_room_motion}” first before joining
                    another room or creating a new one.
                  </p>
                </div>
                <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
                  <a
                    className="greenBtn"
                    href={"/room?room=" + lockInfo.locked_room_id}
                  >
                    Open my room
                  </a>
                  <button
                    type="button"
                    className="danger"
                    onClick={async () => {
                      if (!confirm("Close the debate room you created?")) return;
                      await request("roomClose", {
                        id: lockInfo.locked_room_id,
                      }).catch(() => {});
                      reload((v) => v + 1);
                    }}
                  >
                    Close my room
                  </button>
                </div>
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
                const openBpTeams =
                  r.format === 2 && r.teams?.length === 4
                    ? r.teams.filter((t) => t.open)
                    : [];
                const activeBpKey =
                  selectedBpTeams[r.id] &&
                  openBpTeams.some((t) => t.key === selectedBpTeams[r.id])
                    ? selectedBpTeams[r.id]
                    : openBpTeams[0]?.key || "";
                const activeBpTeam =
                  openBpTeams.find((t) => t.key === activeBpKey) ||
                  openBpTeams[0];
                const activeBpOpenSlots = activeBpTeam
                  ? activeBpTeam.slots.filter((sl) => !sl.takenByUid)
                  : [];
                const activeBpPickKey = activeBpTeam
                  ? `${r.id}-t-${activeBpTeam.key}`
                  : "";
                const activeBpChoice = activeBpTeam
                  ? (selectedSlots[activeBpPickKey] ??
                    activeBpOpenSlots[0]?.index)
                  : undefined;
                return (
                  <article key={r.id} className="panel roomCard">
                    <div className="row spread">
                      <span
                        className={
                          "roomBadge " + (r.stage === "Live" ? "live" : "")
                        }
                      >
                        {r.phase === "Prep"
                          ? "Team prep"
                          : r.stage === "Live"
                            ? "Live debate"
                            : "Open lobby"}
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
                    {r.format === 2 && r.teams && r.teams.length === 4 ? (
                      <div className="bpSessionBenches">
                        {([0, 1] as const).map((bench) => (
                          <div
                            key={bench}
                            className={"bpBenchBox " + (bench === 0 ? "gov" : "opp")}
                          >
                            <span className="bpBenchTitle">
                              {bench === 0
                                ? "Government Bench"
                                : "Opposition Bench"}
                            </span>
                            <div className="bpSessionPair">
                              {r.teams!
                                .filter((t) => t.bench === bench)
                                .map((t) => {
                                  const isSelected =
                                    activeBpTeam?.key === t.key && t.open;
                                  return (
                                    <button
                                      type="button"
                                      key={t.key}
                                      disabled={!t.open}
                                      className={
                                        "bpSessionTeamCard" +
                                        (t.open ? " selectable" : "") +
                                        (isSelected ? " selected" : "")
                                      }
                                      onClick={() => {
                                        if (!t.open) return;
                                        setSelectedBpTeams((prev) => ({
                                          ...prev,
                                          [r.id]: t.key,
                                        }));
                                      }}
                                    >
                                      <div className="row spread">
                                        <strong>
                                          {t.name}{" "}
                                          <span className="bpCodeTag">
                                            {t.code}
                                          </span>
                                        </strong>
                                        <small>
                                          {t.open_count > 0
                                            ? `${t.open_count} open`
                                            : "Full"}
                                        </small>
                                      </div>
                                      {t.slots.map((sl) => (
                                        <span
                                          key={sl.index}
                                          className="slotLine"
                                        >
                                          {sl.role
                                            .replace("Government ", "Gov. ")
                                            .replace("Opposition ", "Opp. ")}
                                          :{" "}
                                          {sl.takenByUid
                                            ? sl.takenByName
                                            : "Open"}
                                        </span>
                                      ))}
                                    </button>
                                  );
                                })}
                            </div>
                            <small className="bpBenchNote">
                              {bench === 0
                                ? "Both teams support the motion, but they compete separately."
                                : "Both teams oppose the motion, but they compete separately."}
                            </small>
                          </div>
                        ))}
                        <div className="bpSessionJudgeRow">
                          <small>Judge</small>
                          <strong>
                            {r.judge_name ? r.judge_name : "Open seat"}
                          </strong>
                        </div>
                      </div>
                    ) : (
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
                            {r.judge_name ? r.judge_name : "Open seat"}
                          </strong>
                        </div>
                      </div>
                    )}
                    {r.is_kicked ? (
                      <small className="danger">
                        You were removed from this debate room.
                      </small>
                    ) : r.locked_room_id ? (
                      <div className="row roomActions">
                        <small>
                          Close your created room first before joining another
                          session.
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
                          (r.format === 2 && r.teams?.length === 4
                            ? openBpTeams.length > 0
                            : r.gov_open || r.opp_open) && (
                            <div className="slotPickers">
                              {r.format === 2 && r.teams?.length === 4 && activeBpTeam ? (
                                <div className="bpJoinPanel">
                                  <small className="bpJoinLabel">
                                    Choose your BP team &amp; speaker seat:
                                  </small>
                                  <div className="toggle bpTeamTabs">
                                    {r.teams.map((t) => (
                                      <button
                                        key={t.key}
                                        type="button"
                                        disabled={!t.open}
                                        className={
                                          activeBpTeam.key === t.key ? "on" : ""
                                        }
                                        onClick={() =>
                                          setSelectedBpTeams((prev) => ({
                                            ...prev,
                                            [r.id]: t.key,
                                          }))
                                        }
                                      >
                                        {t.code}
                                        <span>
                                          {t.open_count > 0
                                            ? ` (${t.open_count})`
                                            : " (Full)"}
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                  <div className="joinSideRow">
                                    <select
                                      aria-label={`${activeBpTeam.name} speaker role`}
                                      value={activeBpChoice ?? ""}
                                      onChange={(e) =>
                                        setSelectedSlots((prev) => ({
                                          ...prev,
                                          [activeBpPickKey]: Number(
                                            e.target.value,
                                          ),
                                        }))
                                      }
                                    >
                                      {activeBpTeam.slots.map((sl) => (
                                        <option
                                          key={sl.index}
                                          value={sl.index}
                                          disabled={!!sl.takenByUid}
                                        >
                                          {sl.role}
                                          {sl.takenByUid
                                            ? ` (Taken: ${sl.takenByName})`
                                            : " (Open)"}
                                        </option>
                                      ))}
                                    </select>
                                    <button
                                      className="greenBtn"
                                      disabled={
                                        !!joining ||
                                        activeBpChoice === undefined
                                      }
                                      onClick={() =>
                                        joinRoom(
                                          r.id,
                                          activeBpTeam.key,
                                          activeBpChoice,
                                        )
                                      }
                                    >
                                      {joining === r.id + activeBpTeam.key
                                        ? "Joining…"
                                        : `Join ${activeBpTeam.name}`}
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  {r.gov_open && (
                                    <div className="joinSideRow">
                                      <select
                                        aria-label="Government speaker role"
                                        value={govChoice ?? ""}
                                        onChange={(e) =>
                                          setSelectedSlots((prev) => ({
                                            ...prev,
                                            [r.id + "-0"]: Number(
                                              e.target.value,
                                            ),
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
                                            [r.id + "-1"]: Number(
                                              e.target.value,
                                            ),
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
                                </>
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
                          {!r.judge_open &&
                            !r.judge_name &&
                            (r.my_slots?.length || 0) > 0 && (
                              <small style={{ color: "#51645d" }}>
                                Release your speaker seat inside the room first
                                to join as Judge.
                              </small>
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
          <>
            {!id && data.length > 0 && (
              <div className="row spread sessionsArchiveHead" style={{ gridColumn: "1 / -1", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <strong>Past session replays</strong>
                  <small style={{ display: "block", color: "#6b5570" }}>
                    Browse recorded, active, or interrupted chambers. For completed Judge scorecards &amp; your personal win/loss record,{" "}
                    <a href="/history" style={{ fontWeight: 700, color: "#512851", textDecoration: "underline" }}>
                      view Round History →
                    </a>
                  </small>
                </div>
              </div>
            )}
            {data.map((r) => {
            const date = new Date(r.created).toLocaleString();
            if (!id)
              return (
                <a
                  className={
                    "sessionCard" + (r.images.length ? "" : " noThumb")
                  }
                  key={r.id}
                  href={"/sessions?id=" + r.id}
                >
                  {r.images.length > 0 ? (
                    <div className="sessionPhoto">
                      <img
                        loading="lazy"
                        src={media(r.id, "image", r.images[0])}
                        alt="Debate chamber"
                      />
                      <span>{r.state}</span>
                    </div>
                  ) : (
                    <div className="sessionTopStrip">
                      <span
                        className={
                          "sessionStatePill" +
                          (r.state === "Decided"
                            ? " decided"
                            : r.state === "Interrupted"
                              ? " interrupted"
                              : "")
                        }
                      >
                        {r.state}
                      </span>
                      <small>{formats[r.format]}</small>
                    </div>
                  )}
                  <article>
                    <small className="sessionDateLine">
                      <CalendarDays size={13} /> {date}
                      {r.images.length > 0 ? ` · ${formats[r.format]}` : ""}
                    </small>
                    <h2>{r.motion}</h2>
                    <div className="row">
                      <UserRound />
                      {r.host} · {r.turns} speech{r.turns === 1 ? "" : "es"}
                    </div>
                    <div className="row spread sessionCardFoot">
                      <strong>
                        {r.ballot ? r.ballot.winner + " wins" : r.judge}
                      </strong>
                      <span className="sessionOpenCta">
                        Open session <ArrowRight />
                      </span>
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
                  {r.images.length > 0 && (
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
                  )}
                  <h3>
                    <Clock3 />
                    Speech recordings ({r.log.length})
                  </h3>
                  {r.log.length === 0 ? (
                    <section className="panel sessionEmptyRecs">
                      <strong>No speeches were recorded in this session</strong>
                      <p style={{ margin: "6px 0 0" }}>
                        {r.state === "Interrupted"
                          ? "This round was interrupted before any timed speech finished."
                          : "No speech logs or audio recordings were saved for this session."}
                      </p>
                    </section>
                  ) : (
                    r.log.map((speech, i) => (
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
                    ))
                  )}
                </div>
                <aside className="panel">
                  <small>
                    {r.judge} · {r.state}
                  </small>
                  {r.ballot && <Scores ballot={r.ballot} format={r.format} />}
                  <p>
                    {r.verdict || r.ballot?.reason || "No decision submitted."}
                  </p>
                  <a
                    href="/history"
                    className="plain"
                    style={{ alignSelf: "flex-start" }}
                  >
                    View completed ballots in History <ArrowRight />
                  </a>
                  {admin &&
                    ["Awaiting ballot", "Decided", "Closed"].includes(r.state) && (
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
                    <div className="dangerZoneBox">
                      <small>
                        <strong>Super admin action:</strong> Permanently removes
                        this session record and all uploaded public media.
                      </small>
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
                        Delete session permanently
                      </button>
                    </div>
                  )}
                </aside>
              </div>
            );
          })}
          </>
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
