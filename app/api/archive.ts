import { type DB, user, reply, requireThat as check, Problem } from "./db";
import { activeRooms } from "./rooms";
import { order } from "../debate";
import { calculate } from "../score";
const uuid = (s: unknown) =>
  typeof s === "string" &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s);
const text = (s: unknown, len: number) =>
  typeof s === "string" ? s.trim().slice(0, len) : "";
export async function listing(db: DB, req: Request, u: URL) {
  const me = await user(db, req);
  check(me, "Sign in first.", 401);
  const id = u.searchParams.get("id") || null,
    kind = u.searchParams.get("kind");
  if (id) check(uuid(id), "Invalid session.");
  if (kind) {
    const turn = Number(u.searchParams.get("turn"));
    check(
      id && ["image", "audio"].includes(kind) && Number.isInteger(turn),
      "Invalid file.",
    );
    const media = (
      await db.query(
        "SELECT mime,content FROM media WHERE round_id=$1 AND turn=$2 AND kind=$3",
        [id, turn, kind],
      )
    ).rows[0];
    check(media, "Media unavailable.", 404);
    return new Response(new Uint8Array(media.content), {
      headers: {
        "Content-Type": media.mime,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=60",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  }
  const q = text(u.searchParams.get("q"), 120);
  const historyMode = u.searchParams.get("history") === "1";
  const offset =
    Math.min(100000, Math.max(0, Number(u.searchParams.get("page")) || 0)) * 12;
  const rows = (
    await db.query(
      `SELECT r.id,r.owner,r.created,r.format,r.judge,r.motion,r.speakers,r.ballot,
 CASE WHEN state='Live' AND updated < now()-interval '2 hours' THEN 'Interrupted' ELSE state END AS state,
 jsonb_array_length(log) AS turns,coalesce(m.display,'Former member') AS host,
 ARRAY(SELECT turn FROM media WHERE round_id=r.id AND kind='image' ORDER BY turn) AS images,
 ARRAY(SELECT turn FROM media WHERE round_id=r.id AND kind='audio') AS clips
 ${id || historyMode ? ",r.log,r.verdict" : ""} FROM rounds r LEFT JOIN members m ON m.uid=r.owner
 WHERE ($1::uuid IS NULL OR r.id=$1)
   ${historyMode ? "AND (r.state='Closed' OR r.ballot IS NOT NULL OR jsonb_array_length(r.log)>0)" : ""}
   AND position(lower($2) in lower(concat_ws(' ',r.motion,r.speakers::text,m.display,r.judge,r.ballot->>'winner')))>0
 ORDER BY r.created DESC LIMIT ${historyMode ? 50 : 13} OFFSET $3`,
      [id, q, offset],
    )
  ).rows;
  return reply({
    sessions: historyMode ? rows : rows.slice(0, 12),
    more: historyMode ? false : rows.length > 12,
    rooms: !id && !historyMode && offset === 0 ? await activeRooms(db, me, q) : [],
  });
}
export async function record(db: DB, req: Request, u: URL, body: any) {
  const me = await user(db, req);
  check(me, "Sign in to host a public session.", 401);
  const id = body?.id || u.searchParams.get("id");
  check(uuid(id), "Invalid session.");
  if (body?.action === "open") {
    const { format, judge } = body;
    check(
      [0, 1, 2].includes(format) &&
        text(body.motion, 6000) &&
        body.consent === true &&
        text(judge, 80).length > 0,
      "Confirm public recording and round details.",
    );
    const speakers = order(format, 60).map((_, i) =>
      text(body.speakers?.[i], 40),
    );
    const result = await db.query(
      "INSERT INTO rounds(id,owner,motion,format,judge,speakers) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING",
      [
        id,
        me.uid,
        text(body.motion, 6000),
        format,
        judge,
        JSON.stringify(speakers),
      ],
    );
    check(result.rowCount, "Session already exists.", 409);
    return reply({ ok: true });
  }
  const r = (
    await db.query("SELECT * FROM rounds WHERE id=$1 FOR UPDATE", [id])
  ).rows[0];
  const moderate =
    body?.action === "moderate" && ["admin", "super"].includes(me.role);
  check(
    r && (r.owner === me.uid || moderate),
    "Cannot update this round.",
    403,
  );
  const turns = order(r.format, 60);
  if (body instanceof Blob) {
    const kind = u.searchParams.get("kind"),
      turn = Number(u.searchParams.get("turn"));
    check(
      turns[turn] &&
        body.size > 0 &&
        body.size <= (kind === "image" ? 480000 : 4000000),
      "File too large or invalid turn.",
    );
    const mime = body.type.split(";")[0];
    const buffer = Buffer.from(await body.arrayBuffer());
    const valid =
      mime === "image/jpeg" && buffer[0] === 255 && buffer[1] === 216;
    const audio =
      (mime === "audio/webm" &&
        buffer.subarray(0, 4).toString("hex") === "1a45dfa3") ||
      (mime === "audio/ogg" && buffer.toString("ascii", 0, 4) === "OggS") ||
      (mime === "audio/mp4" && buffer.toString("ascii", 4, 8) === "ftyp");
    check(
      kind === "image" ? valid : kind === "audio" && audio,
      "Unsupported media format.",
    );
    await db.query(
      "INSERT INTO media VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
      [id, turn, kind, mime, buffer],
    );
    return reply({ ok: true });
  }
  check(
    moderate || (!r.ballot && body.action === "sync"),
    "A submitted ballot can only be edited by an administrator.",
    409,
  );
  const log = moderate ? r.log : body.log;
  check(
    Array.isArray(log) &&
      log.length >= r.log.length &&
      log.length <= turns.length,
    "Invalid speech count.",
  );
  const speeches = log.map((x: any, i: number) => ({
    speaker: text(x.speaker, 40),
    role: turns[i].role,
    team: turns[i].team,
    seconds: Math.min(430, Math.max(0, Number(x.seconds) || 0)),
    text: text(x.text, 18000),
    feedback: text(x.feedback, 600),
    synthetic: !!x.synthetic,
  }));
  let ballot = null;
  if (body.ballot) {
    check(
      speeches.length === turns.length,
      "Wait for every speech before scoring.",
    );
    try {
      ballot = calculate(r.format, body.ballot);
    } catch (e) {
      throw new Problem((e as Error).message);
    }
  }
  const state = ballot
    ? "Decided"
    : speeches.length === turns.length
      ? "Awaiting ballot"
      : body.closed
        ? "Ended early"
        : "Live";
  await db.query(
    "UPDATE rounds SET log=$2,state=$3,ballot=$4,verdict=$5,updated=now() WHERE id=$1",
    [
      id,
      JSON.stringify(speeches),
      state,
      ballot,
      moderate ? ballot?.reason : text(body.verdict, 3600),
    ],
  );
  return reply({ ok: true });
}
