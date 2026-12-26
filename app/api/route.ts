import {
  account,
  allowed,
  failure,
  Problem,
  rate,
  rawSessionId,
  reply,
  requireThat as check,
  transaction,
  user,
} from "./db";
import { club, avatarImage, saveAvatar } from "./club";
import { pushPublicKey } from "./push";
import { listing, record } from "./archive";
import { roomAction, watchRoom } from "./rooms";
import { generateBrief, saveBriefFeedback } from "./brief";
export const maxDuration = 60;
export async function GET(req: Request) {
  try {
    const u = new URL(req.url);
    if (u.searchParams.get("task") === "archive")
      return await transaction((db) => listing(db, req, u));
    if (u.searchParams.get("task") === "roomWatch")
      return await transaction((db) => watchRoom(db, req, u));
    if (u.searchParams.get("task") === "avatar")
      return await avatarImage(req, u);
    return reply({
      ai: false,
      voice: false,
      briefReady: !!(
        process.env.GEMINI_API_KEY?.trim() ||
        process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
        process.env.GROQ_API_KEY?.trim() ||
        (process.env.IUBDC_FREE_GATEWAY === "1" &&
          (process.env.VERCEL || process.env.AI_GATEWAY_API_KEY?.trim()))
      ),
      googleAuth: !!(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ),
      pushPublicKey: pushPublicKey(),
      ice: process.env.ICE_SERVERS
        ? JSON.parse(process.env.ICE_SERVERS)
        : [{ urls: "stun:stun.l.google.com:19302" }],
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request) {
  try {
    check(allowed(req), "Use the IUBDC website.", 403);
    const url = new URL(req.url),
      task = url.searchParams.get("task") || "";
    check(
      Number(req.headers.get("content-length") || 0) < 4200000,
      "Request too large.",
      413,
    );
    if (task === "avatar") {
      const blob = await req.blob();
      return await transaction((db) => saveAvatar(db, req, blob));
    }
    const d = task === "upload" ? await req.blob() : await req.json();
    if (task === "brief") return await generateBrief(req, d);
    if (task === "briefFeedback") return await saveBriefFeedback(req, d);
    if (task === "account") return await account(req, d);
    // Zero-DB fast path: logged-out visitors checking club session state use 0 Postgres connections
    if (task === "club" && d?.action === "read" && !rawSessionId(req)) {
      return reply({
        me: null,
        people: [],
        fellows: [],
        myRecord: null,
        events: [],
        entries: [],
        fixtures: [],
      });
    }
    if (task === "open" || task === "offer")
      await rate("new:" + req.headers.get("x-real-ip"), 40);
    return await transaction(async (db) => {
      if (task === "club") return club(db, req, d);
      if (
        [
          "roomCreate",
          "roomOpen",
          "roomClose",
          "roomJoin",
          "roomSlot",
          "roomControl",
          "roomPulse",
          "roomLeavePeer",
        ].includes(task)
      )
        return roomAction(db, req, task, d);
      if (["open", "sync", "upload"].includes(task))
        return record(db, req, url, d);
      const { id, sdp } = d;
      check(
        /^[a-f0-9]{48}$/.test(id) && String(sdp).length < 48000,
        "Invalid invite.",
      );
      const now = Date.now();
      if (task === "offer") {
        const me = await user(db, req);
        check(me, "Sign in to host a room.", 401);
        await db.query("DELETE FROM signals WHERE expires<$1", [now]);
        await db.query("INSERT INTO signals VALUES ($1,$2,$3,NULL,$4)", [
          id,
          now + 600000,
          sdp,
          me.uid,
        ]);
      } else if (task === "read") {
        const me = await user(db, req);
        check(me, "Sign in first.", 401);
        const row = (
          await db.query(
            "SELECT offer,answer FROM signals WHERE id=$1 AND expires>$2",
            [id, now],
          )
        ).rows[0];
        check(row, "Request a new invite.", 404);
        return reply(row);
      } else if (task === "answer") {
        const me = await user(db, req);
        check(me, "Sign in first.", 401);
        check(
          (
            await db.query(
              "UPDATE signals SET answer=$1 WHERE id=$2 AND expires>$3 AND answer IS NULL",
              [sdp, id, now],
            )
          ).rowCount,
          "Invite already used or expired.",
        );
      } else if (task === "discard") {
        const me = await user(db, req);
        await db.query("DELETE FROM signals WHERE id=$1 AND owner=$2", [
          id,
          me?.uid,
        ]);
      } else throw new Problem("Unknown action.");
      return reply({ ok: true });
    });
  } catch (e) {
    return failure(e);
  }
}
