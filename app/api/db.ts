import { Pool, type PoolClient } from "pg";
import { scrypt, randomBytes, timingSafeEqual, createHash } from "node:crypto";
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
const dbUrl =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_PRISMA_URL;
const pool = new Pool({
  connectionString: dbUrl,
  max: process.env.VERCEL ? 2 : 4,
  connectionTimeoutMillis: 8000,
  idleTimeoutMillis: 10000,
});
export async function transaction<T>(fn: (db: DB) => Promise<T>) {
  requireThat(dbUrl, "Club storage is not configured.", 503);
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query("SET LOCAL search_path TO iubdc,pg_catalog");
    const result = await fn(db);
    await db.query("COMMIT");
    return result;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
export const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const token = (req: Request) =>
  hash(
    req.headers
      .get("cookie")
      ?.match(/(?:^|; *)iubdc_session=([a-f0-9]{64})/)?.[1] || "",
  );
export async function user(db: DB, req: Request) {
  const { rows } = await db.query(
    "UPDATE tokens t SET seen=now() FROM members m WHERE t.digest=$1 AND t.uid=m.uid AND t.expires>now() RETURNING m.uid,m.handle,m.role,m.display,m.club,m.bio,m.preferred,(m.avatar IS NOT NULL) AS has_avatar,m.avatar_v",
    [token(req)],
  );
  return rows[0] as
    | {
        uid: string;
        handle: string;
        role: string;
        display: string;
        club: string;
        bio: string;
        preferred: number;
        has_avatar: boolean;
        avatar_v: number;
      }
    | undefined;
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
export async function rate(key: string, max: number) {
  const hits = await transaction(async (db) => {
    const r = await db.query(
      "INSERT INTO limits VALUES($1,1,now()+interval '10 minutes') ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN limits.expires<=now() THEN 1 ELSE limits.hits+1 END, expires=CASE WHEN limits.expires<=now() THEN excluded.expires ELSE limits.expires END RETURNING hits",
      [hash(key)],
    );
    if (Math.random() < 0.05)
      await db.query("DELETE FROM limits WHERE expires<now()");
    return r.rows[0].hits;
  });
  requireThat(hits <= max, "Too many requests. Try again in ten minutes.", 429);
}
export async function account(req: Request, data: any) {
  const { action, password } = data;
  if (action !== "logout")
    await rate(
      "auth:" +
        (req.headers.get("x-vercel-forwarded-for") ||
          req.headers.get("x-real-ip") ||
          "local"),
      30,
    );
  return transaction(async (db) => {
    const cookie = (id: string) => {
      const r = reply({ ok: true });
      r.headers.set(
        "set-cookie",
        "iubdc_session=" +
          id +
          "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
          (id ? 604800 : 0) +
          (process.env.VERCEL || req.url.startsWith("https:")
            ? "; Secure"
            : ""),
      );
      return r;
    };
    if (action === "logout") {
      await db.query("DELETE FROM tokens WHERE digest=$1", [token(req)]);
      return cookie("");
    }
    const handle = String(data.handle || "")
      .trim()
      .toLowerCase();
    requireThat(
      /^[a-z0-9_]{3,32}$/.test(handle),
      "Use 3–32 letters, numbers or underscores.",
    );
    requireThat(
      typeof password === "string" &&
        password.length >= 10 &&
        password.length <= 200,
      "Use a password of 10–200 characters.",
    );
    const salt = randomBytes(16).toString("hex");
    let uid = crypto.randomUUID() as string;
    if (action === "changePassword") {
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
    }
    if (action === "register" || action === "createMember") {
      if (action === "createMember")
        requireThat(
          (await user(db, req))?.role === "super",
          "Only IUBDC can perform this action.",
          403,
        );
      requireThat(handle !== "iubdc", "That username is reserved.");
      const h = salt + ":" + (await derive(password, salt)).toString("hex");
      const r = await db.query(
        "INSERT INTO members(uid,handle,display,password_hash) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
        [
          uid,
          handle,
          String(data.display || handle)
            .trim()
            .slice(0, 40) || handle,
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
    const id = randomBytes(32).toString("hex");
    await db.query("DELETE FROM tokens WHERE digest=$1 OR expires<now()", [
      token(req),
    ]);
    await db.query(
      "INSERT INTO tokens(digest,uid,expires) VALUES($1,$2,now()+interval '7 days')",
      [hash(id), uid],
    );
    await db.query(
      "UPDATE members SET last_login=now(),logins=logins+1 WHERE uid=$1",
      [uid],
    );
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
