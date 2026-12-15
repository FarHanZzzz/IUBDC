import { type DB, user, reply, requireThat as check } from "./db";

const uuid = (s: unknown) =>
  typeof s === "string" &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s);
const str = (v: unknown, n: number) =>
  typeof v === "string" ? v.trim().slice(0, n) : "";
const validInvite = (v: unknown, seat: "opponent" | "judge") =>
  typeof v === "string" &&
  new RegExp(`^#${seat}-[a-f0-9]{48}$`).test(v);

export async function activeRooms(db: DB, meUid: string, q: string) {
  const rows = (
    await db.query(
      `SELECT r.id,r.owner,r.motion,r.format,r.host_side,r.opponent_mode,r.judge_mode,
        r.gov_name,r.opp_name,r.judge_name,r.gov_uid,r.opp_uid,r.judge_uid,
        r.opponent_invite IS NOT NULL AS has_opp_invite,
        r.judge_invite IS NOT NULL AS has_judge_invite,
        r.stage,r.round_id,r.created,r.updated,
        coalesce(m.display,'Host') AS host_name
       FROM rooms r LEFT JOIN members m ON m.uid=r.owner
       WHERE ((r.stage='Lobby' AND r.updated > now() - interval '30 minutes')
          OR (r.stage='Live' AND r.updated > now() - interval '2 hours'))
         AND position(lower($1) in lower(concat_ws(' ',r.motion,r.gov_name,r.opp_name,m.display))) > 0
       ORDER BY (r.stage='Live') DESC, r.updated DESC
       LIMIT 24`,
      [q],
    )
  ).rows;
  return rows.map((r: any) => ({
    id: r.id,
    motion: r.motion,
    format: r.format,
    host_side: r.host_side,
    opponent_mode: r.opponent_mode,
    judge_mode: r.judge_mode,
    gov_name: r.gov_name,
    opp_name: r.opp_name,
    judge_name: r.judge_name,
    gov_open:
      r.stage === "Lobby" &&
      r.host_side === 1 &&
      r.opponent_mode === "Live opponent" &&
      !r.gov_uid &&
      r.has_opp_invite,
    opp_open:
      r.stage === "Lobby" &&
      r.host_side === 0 &&
      r.opponent_mode === "Live opponent" &&
      !r.opp_uid &&
      r.has_opp_invite,
    judge_open:
      r.stage === "Lobby" &&
      r.judge_mode === "Human judge" &&
      !r.judge_uid &&
      r.has_judge_invite,
    stage: r.stage,
    round_id: r.round_id,
    host_name: r.host_name,
    is_mine: r.owner === meUid,
    updated: r.updated,
  }));
}

export async function watchRoom(db: DB, req: Request, u: URL) {
  const me = await user(db, req);
  check(me, "Sign in first.", 401);
  const id = u.searchParams.get("id");
  check(uuid(id), "Invalid room.");
  const r = (
    await db.query(
      `SELECT r.id,r.motion,r.format,r.host_side,r.opponent_mode,r.judge_mode,
        r.gov_name,r.opp_name,r.judge_name,r.stage,r.live_state,r.round_id,
        coalesce(m.display,'Host') AS host_name
       FROM rooms r LEFT JOIN members m ON m.uid=r.owner
       WHERE r.id=$1`,
      [id],
    )
  ).rows[0];
  check(r, "This debate room has closed.", 404);
  return reply({ room: r });
}

export async function roomAction(db: DB, req: Request, task: string, d: any) {
  const me = await user(db, req);
  check(me, "Sign in first.", 401);
  const now = Date.now();

  if (task === "roomOpen" || task === "roomSync") {
    const id = d?.id;
    check(uuid(id), "Invalid room.");
    const format = Number(d.format);
    const hostSide = Number(d.host_side);
    const stage = ["Lobby", "Live", "Complete"].includes(d.stage)
      ? d.stage
      : "Lobby";
    check([0, 1, 2].includes(format) && [0, 1].includes(hostSide), "Invalid room setup.");
    const motion = str(d.motion, 6000) || "Open debate";
    const oppMode = str(d.opponent_mode, 40) || "Pass the mic";
    const judgeMode = str(d.judge_mode, 40) || "Self-review";
    const oppInvite = validInvite(d.opponent_invite, "opponent")
      ? d.opponent_invite
      : null;
    const judgeInvite = validInvite(d.judge_invite, "judge")
      ? d.judge_invite
      : null;
    const govName = str(d.gov_name, 60);
    const oppName = str(d.opp_name, 60);
    const judgeName = str(d.judge_name, 60);
    const roundId = uuid(d.round_id) ? d.round_id : null;
    const liveState = JSON.stringify(d.live_state || {});
    check(liveState.length <= 120000, "Room state too large.");

    const existing = (
      await db.query("SELECT owner,gov_uid,opp_uid,judge_uid FROM rooms WHERE id=$1 FOR UPDATE", [id])
    ).rows[0];
    if (existing) {
      check(existing.owner === me.uid, "Only the room host can update this room.", 403);
      const govUid =
        hostSide === 0
          ? me.uid
          : stage === "Lobby" && oppInvite
            ? null
            : existing.gov_uid;
      const oppUid =
        hostSide === 1
          ? me.uid
          : stage === "Lobby" && oppInvite
            ? null
            : existing.opp_uid;
      const judgeUid =
        stage === "Lobby" && judgeInvite ? null : existing.judge_uid;
      const keepOpp =
        oppMode === "Live opponent" && !(hostSide === 0 ? oppUid : govUid);
      const keepJudge = judgeMode === "Human judge" && !judgeUid;
      await db.query(
        `UPDATE rooms SET motion=$2,format=$3,host_side=$4,opponent_mode=$5,judge_mode=$6,
          gov_name=$7,opp_name=$8,judge_name=$9,gov_uid=$10,opp_uid=$11,judge_uid=$12,
          opponent_invite=CASE WHEN $13::text IS NOT NULL THEN $13::text WHEN $18::boolean THEN opponent_invite ELSE NULL END,
          judge_invite=CASE WHEN $14::text IS NOT NULL THEN $14::text WHEN $19::boolean THEN judge_invite ELSE NULL END,
          stage=$15,live_state=$16,round_id=COALESCE($17,round_id),updated=now()
         WHERE id=$1`,
        [
          id,
          motion,
          format,
          hostSide,
          oppMode,
          judgeMode,
          govName,
          oppName,
          judgeName,
          govUid,
          oppUid,
          judgeUid,
          oppInvite,
          judgeInvite,
          stage,
          liveState,
          roundId,
          keepOpp,
          keepJudge,
        ],
      );
    } else {
      await db.query(
        `INSERT INTO rooms(id,owner,motion,format,host_side,opponent_mode,judge_mode,gov_name,opp_name,judge_name,gov_uid,opp_uid,opponent_invite,judge_invite,stage,live_state,round_id)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [
          id,
          me.uid,
          motion,
          format,
          hostSide,
          oppMode,
          judgeMode,
          govName,
          oppName,
          judgeName,
          hostSide === 0 ? me.uid : null,
          hostSide === 1 ? me.uid : null,
          oppInvite,
          judgeInvite,
          stage,
          liveState,
          roundId,
        ],
      );
    }
    await db.query("DELETE FROM spectators WHERE expires<$1", [now]);
    const spectators = (
      await db.query(
        "SELECT id,offer FROM spectators WHERE room_id=$1 AND answer IS NULL AND expires>$2",
        [id, now],
      )
    ).rows;
    return reply({ ok: true, spectators });
  }

  if (task === "roomClose") {
    const id = d?.id;
    check(uuid(id), "Invalid room.");
    await db.query("DELETE FROM rooms WHERE id=$1 AND owner=$2", [id, me.uid]);
    return reply({ ok: true });
  }

  if (task === "roomJoin") {
    const id = d?.id;
    const role = d?.role === "judge" ? "judge" : "opponent";
    check(uuid(id), "Invalid room.");
    const r = (
      await db.query("SELECT * FROM rooms WHERE id=$1 FOR UPDATE", [id])
    ).rows[0];
    check(r, "Debate room not found or already closed.", 404);
    check(r.owner !== me.uid, "You are already hosting this room.");
    check(r.stage === "Lobby", "This debate has already started. Spectate as audience instead.");
    if (role === "opponent") {
      const taken = r.host_side === 0 ? r.opp_uid : r.gov_uid;
      check(
        r.opponent_mode === "Live opponent" && r.opponent_invite && !taken,
        "That bench is already occupied.",
        409,
      );
      if (r.host_side === 0) {
        await db.query(
          "UPDATE rooms SET opp_uid=$2,opp_name=$3,opponent_invite=NULL,updated=now() WHERE id=$1",
          [id, me.uid, me.display],
        );
      } else {
        await db.query(
          "UPDATE rooms SET gov_uid=$2,gov_name=$3,opponent_invite=NULL,updated=now() WHERE id=$1",
          [id, me.uid, me.display],
        );
      }
      return reply({ invite: r.opponent_invite });
    }
    check(
      r.judge_mode === "Human judge" && r.judge_invite && !r.judge_uid,
      "A judge is already seated in this room.",
      409,
    );
    await db.query(
      "UPDATE rooms SET judge_uid=$2,judge_name=$3,judge_invite=NULL,updated=now() WHERE id=$1",
      [id, me.uid, me.display],
    );
    return reply({ invite: r.judge_invite });
  }

  if (task === "watchOffer") {
    const { id, roomId, sdp } = d;
    check(
      /^[a-f0-9]{48}$/.test(id) && uuid(roomId) && String(sdp).length < 48000,
      "Invalid spectator request.",
    );
    const r = (
      await db.query("SELECT stage FROM rooms WHERE id=$1", [roomId])
    ).rows[0];
    check(r && r.stage !== "Complete", "This live stream has ended.", 404);
    await db.query("DELETE FROM spectators WHERE expires<$1", [now]);
    await db.query(
      "INSERT INTO spectators(id,room_id,uid,offer,expires) VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO UPDATE SET offer=$4,answer=NULL,expires=$5",
      [id, roomId, me.uid, sdp, now + 120000],
    );
    return reply({ ok: true });
  }

  if (task === "watchRead") {
    const { id } = d;
    check(/^[a-f0-9]{48}$/.test(id), "Invalid spectator request.");
    const row = (
      await db.query(
        "SELECT answer FROM spectators WHERE id=$1 AND uid=$2 AND expires>$3",
        [id, me.uid, now],
      )
    ).rows[0];
    check(row, "Spectator connection expired.", 404);
    return reply({ answer: row.answer || null });
  }

  if (task === "watchAnswer") {
    const { id, roomId, sdp } = d;
    check(
      /^[a-f0-9]{48}$/.test(id) && uuid(roomId) && String(sdp).length < 48000,
      "Invalid spectator answer.",
    );
    const updated = (
      await db.query(
        "UPDATE spectators SET answer=$1 WHERE id=$2 AND room_id=$3 AND room_id IN (SELECT id FROM rooms WHERE owner=$4)",
        [sdp, id, roomId, me.uid],
      )
    ).rowCount;
    check(updated, "Spectator offer not found.", 404);
    return reply({ ok: true });
  }

  check(false, "Unknown room action.");
}
