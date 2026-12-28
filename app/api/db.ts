import { Pool, type PoolClient } from "pg";
import {
  scrypt,
  randomBytes,
  randomInt,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { OFFICIAL_GMAIL, mailConfigured, sendGmail } from "./mailer";
export type DB = PoolClient;
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function requireThat(
  ok: unknown,
  message: string,
  status = 400,
): asserts ok {
  if (!ok) throw new Problem(message, status);
}
function normalizeDbUrl(raw?: string) {
  if (!raw) return raw;
  try {
    const u = new URL(raw);
    if (
      u.searchParams.get("sslmode") === "require" &&
      !u.searchParams.has("uselibpqcompat") &&
      !u.searchParams.has("sslrootcert")
    ) {
      u.searchParams.set("uselibpqcompat", "true");
    }
    return u.toString();
  } catch {
    return raw;
  }
}
const dbUrl = normalizeDbUrl(
  process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL,
);
const pool = new Pool({
  connectionString: dbUrl,
  max: process.env.VERCEL ? 3 : 8,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: process.env.VERCEL ? 3000 : 15000,
  allowExitOnIdle: true,
  statement_timeout: 15000,
});
pool.on("error", (err) => {
  console.error("IUBDC PG pool idle error:", err?.message || err);
});

const TRANSIENT_PG_CODES = new Set([
  "53300", // too_many_connections / MaxClientsInSessionMode
  "53400", // configuration_limit_exceeded
  "08000", // connection_exception
  "08001", // sqlclient_unable_to_establish_sqlconnection
  "08003", // connection_does_not_exist
  "08006", // connection_failure
  "40001", // serialization_failure
  "40P01", // deadlock_detected
  "57P01", // admin_shutdown
  "57P03", // cannot_connect_now
]);

function isTransientDbError(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const code = String((e as any).code || "");
  if (TRANSIENT_PG_CODES.has(code)) return true;
  const msg = String((e as any).message || "").toLowerCase();
  return (
    msg.includes("maxclientsinsessionmode") ||
    msg.includes("max clients reached") ||
    msg.includes("too many clients") ||
    msg.includes("connection terminated") ||
    msg.includes("timeout exceeded when trying to connect") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("epipe")
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fastQuery(text: string, values?: unknown[]) {
  requireThat(dbUrl, "Club storage is not configured.", 503);
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await pool.query(text, values);
    } catch (e) {
      lastErr = e;
      if (attempt < 2 && isTransientDbError(e)) {
        await sleep(160 * (attempt + 1) + Math.floor(Math.random() * 180));
        continue;
      }
      throw e;
    }
  }
  throw lastErr;
}
export { parseGmail, validateGmail } from "../emailValidation";
import { validateGmail } from "../emailValidation";
const SCHEMA_SQL = `
CREATE SCHEMA IF NOT EXISTS iubdc;
CREATE TABLE IF NOT EXISTS iubdc.members(
 uid text PRIMARY KEY, handle text UNIQUE NOT NULL, password_hash text NOT NULL, display text NOT NULL,
 email text NOT NULL DEFAULT '',
 club text NOT NULL DEFAULT '', bio text NOT NULL DEFAULT '', preferred smallint NOT NULL DEFAULT 1,
 role text NOT NULL DEFAULT 'member' CHECK(role IN ('member','super','admin')),
 avatar bytea, avatar_mime text, avatar_v integer NOT NULL DEFAULT 0,
 availability jsonb NOT NULL DEFAULT '[]'::jsonb,
 profile_completed boolean NOT NULL DEFAULT false,
 tour_completed boolean NOT NULL DEFAULT false,
 reset_hash text, reset_expires timestamptz, reset_requested timestamptz,
 created timestamptz DEFAULT now(), last_login timestamptz, logins integer DEFAULT 0,
 CHECK(handle<>'iubdc' OR role='super')
);
ALTER TABLE iubdc.members ADD COLUMN IF NOT EXISTS email text NOT NULL DEFAULT '';
ALTER TABLE iubdc.members ADD COLUMN IF NOT EXISTS avatar bytea;
ALTER TABLE iubdc.members ADD COLUMN IF NOT EXISTS avatar_mime text;
ALTER TABLE iubdc.members ADD COLUMN IF NOT EXISTS avatar_v integer NOT NULL DEFAULT 0;
ALTER TABLE iubdc.members ADD COLUMN IF NOT EXISTS availability jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE iubdc.members ADD COLUMN IF NOT EXISTS profile_completed boolean NOT NULL DEFAULT false;
ALTER TABLE iubdc.members ADD COLUMN IF NOT EXISTS tour_completed boolean NOT NULL DEFAULT false;
ALTER TABLE iubdc.members ADD COLUMN IF NOT EXISTS reset_hash text;
ALTER TABLE iubdc.members ADD COLUMN IF NOT EXISTS reset_expires timestamptz;
ALTER TABLE iubdc.members ADD COLUMN IF NOT EXISTS reset_requested timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS members_email_unique ON iubdc.members(lower(email)) WHERE email <> '';
CREATE TABLE IF NOT EXISTS iubdc.follows(
 follower_uid text REFERENCES iubdc.members ON DELETE CASCADE,
 following_uid text REFERENCES iubdc.members ON DELETE CASCADE,
 created timestamptz DEFAULT now(),
 PRIMARY KEY(follower_uid, following_uid),
 CHECK(follower_uid <> following_uid)
);
CREATE INDEX IF NOT EXISTS follows_following ON iubdc.follows(following_uid);
CREATE TABLE IF NOT EXISTS iubdc.notifications(
 id text PRIMARY KEY,
 uid text NOT NULL REFERENCES iubdc.members ON DELETE CASCADE,
 actor_uid text REFERENCES iubdc.members ON DELETE SET NULL,
 kind text NOT NULL DEFAULT 'availability',
 title text NOT NULL,
 body text NOT NULL DEFAULT '',
 seen boolean NOT NULL DEFAULT false,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_uid ON iubdc.notifications(uid, created DESC);
CREATE TABLE IF NOT EXISTS iubdc.tokens(
 digest text PRIMARY KEY, uid text REFERENCES iubdc.members ON DELETE CASCADE, expires timestamptz NOT NULL, seen timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS token_members ON iubdc.tokens(uid);
CREATE TABLE IF NOT EXISTS iubdc.limits(bucket text PRIMARY KEY, hits int NOT NULL, expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS iubdc.signals(id text PRIMARY KEY,expires bigint NOT NULL,offer text NOT NULL,answer text,owner text REFERENCES iubdc.members ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS signals_owner ON iubdc.signals(owner);
CREATE TABLE IF NOT EXISTS iubdc.events(id text PRIMARY KEY,title text NOT NULL,starts bigint NOT NULL,format int NOT NULL,details text NOT NULL,owner text NOT NULL,stage text NOT NULL DEFAULT 'Registration',motion text);
CREATE TABLE IF NOT EXISTS iubdc.entries(event text REFERENCES iubdc.events ON DELETE CASCADE,uid text NOT NULL,team text NOT NULL,PRIMARY KEY(event,uid),UNIQUE(event,team));
CREATE TABLE IF NOT EXISTS iubdc.fixtures(id text PRIMARY KEY,event text REFERENCES iubdc.events ON DELETE CASCADE,gov text NOT NULL,opp text NOT NULL,winner text,invite text,expires bigint);
CREATE INDEX IF NOT EXISTS fixtures_event ON iubdc.fixtures(event);
CREATE TABLE IF NOT EXISTS iubdc.rounds(
 id uuid PRIMARY KEY, owner text REFERENCES iubdc.members ON DELETE SET NULL, created timestamptz DEFAULT now(), updated timestamptz DEFAULT now(),
 motion text NOT NULL, format int NOT NULL CHECK(format BETWEEN 0 AND 2), judge text NOT NULL,
 judge_uid text REFERENCES iubdc.members ON DELETE SET NULL,
 speakers jsonb NOT NULL, participants jsonb NOT NULL DEFAULT '{}'::jsonb,
 log jsonb DEFAULT '[]', state text DEFAULT 'Live', ballot jsonb, verdict text DEFAULT ''
);
ALTER TABLE iubdc.rounds ADD COLUMN IF NOT EXISTS judge_uid text REFERENCES iubdc.members ON DELETE SET NULL;
ALTER TABLE iubdc.rounds ADD COLUMN IF NOT EXISTS participants jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS by_date ON iubdc.rounds(created DESC);
CREATE INDEX IF NOT EXISTS rounds_owner ON iubdc.rounds(owner);
CREATE TABLE IF NOT EXISTS iubdc.media(
 round_id uuid REFERENCES iubdc.rounds ON DELETE CASCADE, turn int, kind text CHECK(kind IN ('audio','image')), mime text NOT NULL, content bytea NOT NULL, PRIMARY KEY(round_id,turn,kind)
);
CREATE TABLE IF NOT EXISTS iubdc.rooms(
 id uuid PRIMARY KEY,
 owner text REFERENCES iubdc.members ON DELETE CASCADE,
 motion text NOT NULL,
 format int NOT NULL CHECK(format BETWEEN 0 AND 2),
 host_side int NOT NULL CHECK(host_side IN (0,1)),
 opponent_mode text NOT NULL,
 judge_mode text NOT NULL,
 gov_name text NOT NULL DEFAULT '',
 opp_name text NOT NULL DEFAULT '',
 judge_name text NOT NULL DEFAULT '',
 gov_uid text REFERENCES iubdc.members ON DELETE SET NULL,
 opp_uid text REFERENCES iubdc.members ON DELETE SET NULL,
 judge_uid text REFERENCES iubdc.members ON DELETE SET NULL,
 opponent_invite text,
 judge_invite text,
 stage text NOT NULL DEFAULT 'Lobby',
 roster jsonb NOT NULL DEFAULT '{}'::jsonb,
 live_state jsonb NOT NULL DEFAULT '{}'::jsonb,
 round_id uuid REFERENCES iubdc.rounds ON DELETE SET NULL,
 mute_seq integer NOT NULL DEFAULT 0,
 mute_locked boolean NOT NULL DEFAULT false,
 kicked jsonb NOT NULL DEFAULT '[]'::jsonb,
 spectator_uids jsonb NOT NULL DEFAULT '[]'::jsonb,
 joined_uids jsonb NOT NULL DEFAULT '[]'::jsonb,
 host_participates boolean NOT NULL DEFAULT true,
 created timestamptz DEFAULT now(),
 updated timestamptz DEFAULT now()
);
ALTER TABLE iubdc.rooms ADD COLUMN IF NOT EXISTS roster jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE iubdc.rooms ADD COLUMN IF NOT EXISTS mute_seq integer NOT NULL DEFAULT 0;
ALTER TABLE iubdc.rooms ADD COLUMN IF NOT EXISTS mute_locked boolean NOT NULL DEFAULT false;
ALTER TABLE iubdc.rooms ADD COLUMN IF NOT EXISTS kicked jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE iubdc.rooms ADD COLUMN IF NOT EXISTS spectator_uids jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE iubdc.rooms ADD COLUMN IF NOT EXISTS joined_uids jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE iubdc.rooms ADD COLUMN IF NOT EXISTS host_participates boolean NOT NULL DEFAULT true;
CREATE INDEX IF NOT EXISTS rooms_updated ON iubdc.rooms(updated DESC);
CREATE TABLE IF NOT EXISTS iubdc.room_peers(
 peer_id text PRIMARY KEY,
 room_id uuid REFERENCES iubdc.rooms ON DELETE CASCADE,
 uid text REFERENCES iubdc.members ON DELETE CASCADE,
 display text NOT NULL,
 club_role text NOT NULL DEFAULT 'member',
 room_role text NOT NULL DEFAULT 'audience',
 mic boolean NOT NULL DEFAULT false,
 cam boolean NOT NULL DEFAULT false,
 seen bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS room_peers_room ON iubdc.room_peers(room_id, seen);
CREATE TABLE IF NOT EXISTS iubdc.room_signals(
 id bigserial PRIMARY KEY,
 room_id uuid REFERENCES iubdc.rooms ON DELETE CASCADE,
 from_peer text NOT NULL,
 to_peer text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('offer','answer','ice')),
 sdp text NOT NULL,
 created bigint NOT NULL
);
ALTER TABLE iubdc.room_signals DROP CONSTRAINT IF EXISTS room_signals_kind_check;
ALTER TABLE iubdc.room_signals ADD CONSTRAINT room_signals_kind_check CHECK(kind IN ('offer','answer','ice'));
CREATE INDEX IF NOT EXISTS room_signals_to ON iubdc.room_signals(to_peer, id);
CREATE INDEX IF NOT EXISTS room_signals_room ON iubdc.room_signals(room_id);
CREATE TABLE IF NOT EXISTS iubdc.spectators(
 id text PRIMARY KEY,
 room_id uuid REFERENCES iubdc.rooms ON DELETE CASCADE,
 uid text REFERENCES iubdc.members ON DELETE CASCADE,
 offer text NOT NULL,
 answer text,
 expires bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS spectators_room ON iubdc.spectators(room_id);
CREATE TABLE IF NOT EXISTS iubdc.motion_briefs(
 key text PRIMARY KEY,
 motion text NOT NULL,
 info text NOT NULL DEFAULT '',
 format smallint NOT NULL DEFAULT 1,
 lens text NOT NULL DEFAULT 'global',
 brief jsonb NOT NULL,
 model text NOT NULL DEFAULT '',
 prompt_version int NOT NULL DEFAULT 1,
 created timestamptz DEFAULT now(),
 created_by text REFERENCES iubdc.members ON DELETE SET NULL,
 hits int NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS motion_briefs_created ON iubdc.motion_briefs(created DESC);
CREATE TABLE IF NOT EXISTS iubdc.brief_feedback(
 key text REFERENCES iubdc.motion_briefs ON DELETE CASCADE,
 uid text REFERENCES iubdc.members ON DELETE CASCADE,
 vote smallint NOT NULL CHECK(vote IN (-1,1)),
 note text NOT NULL DEFAULT '',
 created timestamptz DEFAULT now(),
 PRIMARY KEY(key,uid)
);
CREATE TABLE IF NOT EXISTS iubdc.push_subs(
 endpoint text PRIMARY KEY,
 uid text REFERENCES iubdc.members ON DELETE CASCADE,
 p256dh text NOT NULL,
 auth text NOT NULL,
 ua text NOT NULL DEFAULT '',
 created timestamptz DEFAULT now(),
 updated timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subs_uid ON iubdc.push_subs(uid);
`;
let schemaReady = false;
async function ensureSchema(db: DB) {
  if (schemaReady) return;
  const checkRow = (
    await db.query(
      "SELECT to_regclass('iubdc.members') AS m, to_regclass('iubdc.fixtures_event') AS idx, to_regclass('iubdc.spectators') AS sp, to_regclass('iubdc.motion_briefs') AS mb, to_regclass('iubdc.brief_feedback') AS bf, to_regclass('iubdc.room_peers') AS rp, to_regclass('iubdc.room_signals') AS rs, to_regclass('iubdc.follows') AS fl, to_regclass('iubdc.notifications') AS nt, to_regclass('iubdc.push_subs') AS ps, EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='iubdc' AND table_name='members' AND column_name='availability') AS av, EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='iubdc' AND table_name='members' AND column_name='tour_completed') AS tc, EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='iubdc' AND table_name='rooms' AND column_name='joined_uids') AS rr, EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='iubdc' AND table_name='rounds' AND column_name='participants') AS rp_col, EXISTS(SELECT 1 FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname='iubdc' AND c.conname='room_signals_kind_check' AND pg_get_constraintdef(c.oid) LIKE '%ice%') AS ice_ok",
    )
  ).rows[0];
  if (!checkRow?.m || !checkRow?.idx || !checkRow?.sp || !checkRow?.mb || !checkRow?.bf || !checkRow?.rp || !checkRow?.rs || !checkRow?.fl || !checkRow?.nt || !checkRow?.ps || !checkRow?.av || !checkRow?.tc || !checkRow?.rr || !checkRow?.rp_col || !checkRow?.ice_ok) {
    await db.query("SELECT pg_advisory_xact_lock(8842101)");
    await db.query(SCHEMA_SQL);
  }
  const secret = process.env.IUBDC_INITIAL_PASSWORD;
  if (secret && secret.length >= 14) {
    const exists = (
      await db.query("SELECT 1 FROM iubdc.members WHERE handle='iubdc'")
    ).rowCount;
    if (!exists) {
      const salt = randomBytes(16).toString("hex");
      const hashHex = (await derive(secret, salt)).toString("hex");
      await db.query(
        "INSERT INTO iubdc.members(uid,handle,display,email,role,password_hash) VALUES($1,'iubdc','IUBDC',$2,'super',$3) ON CONFLICT(handle) DO NOTHING",
        [crypto.randomUUID(), OFFICIAL_GMAIL, salt + ":" + hashHex],
      );
    }
  }
  await db.query(
    "UPDATE iubdc.members SET email=$1 WHERE handle='iubdc' AND email='' AND NOT EXISTS(SELECT 1 FROM iubdc.members WHERE lower(email)=lower($1))",
    [OFFICIAL_GMAIL],
  );
  schemaReady = true;
}
export async function transaction<T>(fn: (db: DB) => Promise<T>) {
  requireThat(dbUrl, "Club storage is not configured.", 503);
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    let db: DB | undefined;
    try {
      db = await pool.connect();
      await db.query("BEGIN");
      await ensureSchema(db);
      await db.query("SET LOCAL search_path TO iubdc,pg_catalog");
      const result = await fn(db);
      await db.query("COMMIT");
      return result;
    } catch (e) {
      if (db) {
        try {
          await db.query("ROLLBACK");
        } catch {}
      }
      lastErr = e;
      if (attempt < 2 && isTransientDbError(e)) {
        await sleep(180 * (attempt + 1) + Math.floor(Math.random() * 220));
        continue;
      }
      throw e;
    } finally {
      if (db) db.release();
    }
  }
  throw lastErr;
}
export const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const rawSessionId = (req: Request) =>
  req.headers
    .get("cookie")
    ?.match(/(?:^|; *)iubdc_session=([a-f0-9]{64})/)?.[1] || "";
export const token = (req: Request) => hash(rawSessionId(req));
const sessionCache = new Map<string, number>();
export function clearSessionCache(digest?: string) {
  if (digest) sessionCache.delete(digest);
  else sessionCache.clear();
}
export async function hasSession(sessionId?: string) {
  if (!dbUrl || !sessionId || !/^[a-f0-9]{64}$/.test(sessionId)) return false;
  const d = hash(sessionId);
  const cachedUntil = sessionCache.get(d);
  if (cachedUntil && cachedUntil > Date.now()) return true;
  const r = await fastQuery(
    "SELECT 1 FROM iubdc.tokens WHERE digest=$1 AND expires>now()",
    [d],
  );
  const ok = (r.rowCount || 0) > 0;
  if (ok) {
    if (sessionCache.size > 2000) sessionCache.clear();
    sessionCache.set(d, Date.now() + 45000);
  } else {
    sessionCache.delete(d);
  }
  return ok;
}
export async function user(db: DB, req: Request) {
  const sid = rawSessionId(req);
  if (!sid) return undefined;
  const dig = hash(sid);
  const { rows } = await db.query(
    "SELECT m.uid,m.handle,m.role,m.display,m.email,m.club,m.bio,m.preferred,(m.avatar IS NOT NULL) AS has_avatar,m.avatar_v,(t.seen < now() - interval '60 seconds') AS stale_seen FROM tokens t JOIN members m ON t.uid=m.uid WHERE t.digest=$1 AND t.expires>now()",
    [dig],
  );
  const row = rows[0];
  if (!row) return undefined;
  if (row.stale_seen) {
    await db.query("UPDATE tokens SET seen=now() WHERE digest=$1", [dig]);
  }
  return {
    uid: row.uid as string,
    handle: row.handle as string,
    role: row.role as string,
    display: row.display as string,
    email: row.email as string,
    club: row.club as string,
    bio: row.bio as string,
    preferred: row.preferred as number,
    has_avatar: Boolean(row.has_avatar),
    avatar_v: Number(row.avatar_v || 0),
  };
}
export const allowed = (req: Request) =>
  req.headers.get("x-floorline") === "room" &&
  (!req.headers.get("sec-fetch-site") ||
    req.headers.get("sec-fetch-site") === "same-origin");
async function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 32768, maxmem: 67108864 }, (err, k) =>
      err ? reject(err) : resolve(k),
    ),
  );
}
export async function derivePasswordHash(password: string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + (await derive(password, salt)).toString("hex");
}
export function sessionCookieHeader(req: Request, id: string) {
  return (
    "iubdc_session=" +
    id +
    "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
    (id ? 604800 : 0) +
    (process.env.VERCEL || req.url.startsWith("https:") ? "; Secure" : "")
  );
}
export async function createSessionForUser(
  db: DB,
  uid: string,
  oldTokenDigest = "",
) {
  const id = randomBytes(32).toString("hex");
  await db.query("DELETE FROM tokens WHERE digest=$1 OR expires<now()", [
    oldTokenDigest,
  ]);
  await db.query(
    "INSERT INTO tokens(digest,uid,expires) VALUES($1,$2,now()+interval '7 days')",
    [hash(id), uid],
  );
  await db.query(
    "UPDATE members SET last_login=now(),logins=logins+1 WHERE uid=$1",
    [uid],
  );
  return id;
}
async function rateInTx(db: DB, key: string, max: number, windowMinutes = 10) {
  const mins = Math.max(1, Math.min(10080, Math.floor(windowMinutes)));
  const r = await db.query(
    "INSERT INTO limits VALUES($1,1,now()+($2 * interval '1 minute')) ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN limits.expires<=now() THEN 1 ELSE limits.hits+1 END, expires=CASE WHEN limits.expires<=now() THEN excluded.expires ELSE limits.expires END RETURNING hits",
    [hash(key), mins],
  );
  if (Math.random() < 0.05)
    await db.query("DELETE FROM limits WHERE expires<now()");
  const hits = r.rows[0].hits;
  requireThat(
    hits <= max,
    mins >= 1440
      ? "Daily limit reached. Cached briefs are still available."
      : mins >= 60
        ? "Hourly limit reached. Try again later or open a cached brief."
        : "Too many requests. Try again in ten minutes.",
    429,
  );
}
export async function rate(key: string, max: number, windowMinutes = 10) {
  await transaction((db) => rateInTx(db, key, max, windowMinutes));
}
export async function account(req: Request, data: any) {
  const { action, password } = data;
  const ip =
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local";
  return transaction(async (db) => {
    if (action !== "logout") {
      // Campus-WiFi friendly: generous shared-IP ceiling (150/10m) + strict per-account+IP limit (20/10m)
      await rateInTx(db, "auth-ip:" + ip, 150);
      const acctKey = String(data.handle || data.email || "")
        .trim()
        .toLowerCase()
        .slice(0, 64);
      if (acctKey) {
        await rateInTx(db, "auth-acct:" + ip + ":" + acctKey, 20);
      }
    }
    const cookie = (id: string) => {
      const r = reply({ ok: true });
      r.headers.set("set-cookie", sessionCookieHeader(req, id));
      return r;
    };
    if (action === "logout") {
      const d = token(req);
      clearSessionCache(d);
      await db.query("DELETE FROM tokens WHERE digest=$1", [d]);
      return cookie("");
    }
    if (action === "adminResetPassword") {
      requireThat(
        (await user(db, req))?.role === "super",
        "Only IUBDC can perform this action.",
        403,
      );
      requireThat(
        typeof password === "string" &&
          password.length >= 8 &&
          password.length <= 200,
        "Use a password of 8–200 characters.",
      );
      const targetUid = String(data.uid || "").trim();
      requireThat(targetUid, "Choose a member.");
      const salt = randomBytes(16).toString("hex");
      const r = await db.query(
        "UPDATE members SET password_hash=$1,reset_hash=NULL,reset_expires=NULL,reset_requested=NULL WHERE uid=$2 AND role<>'super'",
        [salt + ":" + (await derive(password, salt)).toString("hex"), targetUid],
      );
      requireThat(r.rowCount, "Cannot reset this account.");
      await db.query("DELETE FROM tokens WHERE uid=$1", [targetUid]);
      clearSessionCache();
      return reply({ ok: true });
    }
    const handle = String(data.handle || "")
      .trim()
      .toLowerCase();
    requireThat(
      /^[a-z0-9_]{3,32}$/.test(handle),
      "Use 3–32 letters, numbers or underscores.",
    );
    if (action === "forgotPassword") {
      const gmail = validateGmail(data.email);
      requireThat(gmail.ok, gmail.ok ? "" : gmail.error);
      const email = gmail.email;
      const m = (
        await db.query(
          "SELECT uid,display,email,role FROM members WHERE handle=$1",
          [handle],
        )
      ).rows[0];
      requireThat(
        m && m.email && m.email.toLowerCase() === email,
        "Username and email do not match an account.",
      );
      if (mailConfigured) {
        const code = String(randomInt(100000, 1000000));
        await db.query(
          "UPDATE members SET reset_hash=$1,reset_expires=now()+interval '15 minutes',reset_requested=NULL WHERE uid=$2",
          [hash(code), m.uid],
        );
        await sendGmail({
          to: m.email,
          subject: "IUBDC password reset code",
          text: `Hello ${m.display},\n\nYour IUBDC password reset code is: ${code}\n\nThis code expires in 15 minutes.`,
        });
        return reply({ ok: true, mode: "code" });
      }
      await db.query("UPDATE members SET reset_requested=now() WHERE uid=$1", [
        m.uid,
      ]);
      return reply({ ok: true, mode: "admin" });
    }
    requireThat(
      typeof password === "string" &&
        password.length >= 8 &&
        password.length <= 200,
      "Use a password of 8–200 characters.",
    );
    const salt = randomBytes(16).toString("hex");
    let uid = crypto.randomUUID() as string;
    if (action === "resetPassword") {
      const code = String(data.code || "").trim();
      requireThat(/^\d{6}$/.test(code), "Enter the 6-digit code from your email.");
      const m = (
        await db.query(
          "SELECT uid FROM members WHERE handle=$1 AND reset_hash=$2 AND reset_expires>now() FOR UPDATE",
          [handle, hash(code)],
        )
      ).rows[0];
      requireThat(m, "Reset code invalid or expired.", 401);
      await db.query(
        "UPDATE members SET password_hash=$1,reset_hash=NULL,reset_expires=NULL,reset_requested=NULL WHERE uid=$2",
        [salt + ":" + (await derive(password, salt)).toString("hex"), m.uid],
      );
      await db.query("DELETE FROM tokens WHERE uid=$1", [m.uid]);
      uid = m.uid;
    } else if (action === "changePassword") {
      const member = await user(db, req);
      requireThat(member && member.handle === handle, "Sign in again.", 401);
      const result = await db.query(
        "SELECT password_hash FROM members WHERE uid=$1 FOR UPDATE",
        [member.uid],
      );
      const [s, h] = result.rows[0].password_hash.split(":");
      requireThat(
        typeof data.current === "string" &&
          data.current.length <= 200 &&
          timingSafeEqual(await derive(data.current, s), Buffer.from(h, "hex")),
        "Incorrect current password.",
        401,
      );
      await db.query("UPDATE members SET password_hash=$1 WHERE uid=$2", [
        salt + ":" + (await derive(password, salt)).toString("hex"),
        member.uid,
      ]);
      await db.query("DELETE FROM tokens WHERE uid=$1 AND digest<>$2", [
        member.uid,
        token(req),
      ]);
      return reply({ ok: true });
    } else if (action === "register" || action === "createMember") {
      if (action === "createMember")
        requireThat(
          (await user(db, req))?.role === "super",
          "Only IUBDC can perform this action.",
          403,
        );
      requireThat(handle !== "iubdc", "That username is reserved.");
      const gmail = validateGmail(data.email);
      requireThat(gmail.ok, gmail.ok ? "" : gmail.error);
      const email = gmail.email;
      if (data.emailConfirm !== undefined) {
        const confirm = validateGmail(data.emailConfirm);
        requireThat(
          confirm.ok && confirm.email === email,
          "Email addresses do not match.",
        );
      }
      const emailTaken = (
        await db.query("SELECT 1 FROM members WHERE lower(email)=$1", [email])
      ).rowCount;
      requireThat(!emailTaken, "That email address is already registered.", 409);
      const h = salt + ":" + (await derive(password, salt)).toString("hex");
      const r = await db.query(
        "INSERT INTO members(uid,handle,display,email,password_hash) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
        [
          uid,
          handle,
          String(data.display || handle)
            .trim()
            .slice(0, 40) || handle,
          email,
          h,
        ],
      );
      requireThat(r.rowCount, "Username already taken.", 409);
      if (action === "createMember") return reply({ ok: true });
    } else {
      requireThat(action === "login", "Invalid request.");
      const m = (
        await db.query(
          "SELECT uid,password_hash FROM members WHERE handle=$1",
          [handle],
        )
      ).rows[0];
      const [s, h] = m?.password_hash.split(":") || [salt, ""];
      const candidate = await derive(password, s);
      requireThat(
        m && timingSafeEqual(candidate, Buffer.from(h, "hex")),
        "Incorrect username or password.",
        401,
      );
      uid = m.uid;
    }
    const id = await createSessionForUser(db, uid, token(req));
    return cookie(id);
  });
}
export function failure(e: unknown) {
  if (e instanceof Problem) return reply({ error: e.message }, e.status);
  console.error(
    "IUBDC server error",
    e instanceof Error ? e.name : "error",
    (e as any)?.code,
  );
  return reply(
    { error: "Service unavailable. Check database and server configuration." },
    503,
  );
}
