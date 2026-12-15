import pg from "pg";
import { readFile, writeFile } from "node:fs/promises";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
function normalizeDbUrl(raw) {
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
if (!dbUrl) throw Error("Set DATABASE_URL first.");
const db = new pg.Client({ connectionString: dbUrl });
await db.connect();
try {
  await db.query(
    await readFile(new URL("../db/schema.sql", import.meta.url), "utf8"),
  );
  const salt = randomBytes(16).toString("hex");
  const secret =
    process.env.IUBDC_INITIAL_PASSWORD || randomBytes(21).toString("base64url");
  if (secret.length < 14)
    throw Error("Owner password needs at least 14 characters.");
  const hash =
    salt +
    ":" +
    scryptSync(secret, salt, 64, { N: 32768, maxmem: 67108864 }).toString(
      "hex",
    );
  const result = await db.query(
    "INSERT INTO iubdc.members(uid,handle,display,role,password_hash) VALUES($1,'iubdc','IUBDC','super',$2) ON CONFLICT(handle) DO NOTHING",
    [randomUUID(), hash],
  );
  if (result.rowCount && !process.env.IUBDC_INITIAL_PASSWORD) {
    await writeFile(
      ".env.owner-" + (db.host === "127.0.0.1" ? "local" : "production"),
      "IUBDC_INITIAL_PASSWORD=" + secret + "\n",
      { mode: 0o600, flag: "wx" },
    );
    console.log(
      "Generated IUBDC owner password saved in the ignored .env.owner file for this environment.",
    );
  }
  console.log("IUBDC schema ready.");
} finally {
  await db.end();
}
