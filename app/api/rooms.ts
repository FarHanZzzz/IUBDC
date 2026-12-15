import { type DB, user, reply, requireThat as check } from "./db";
import { speakerSlots } from "../debate";

const uuid = (s: unknown) =>
  typeof s === "string" &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s);
const str = (v: unknown, n: number) =>
  typeof v === "string" ? v.trim().slice(0, n) : "";
const validInvite = (v: unknown, seat: "opponent" | "judge") =>
  typeof v === "string" &&
  new RegExp(`^#${seat}-[a-f0-9]{48}$`).test(v);

type Roster = Record<string, { uid: string; name: string }>;

function parseRoster(raw: unknown, format: number): Roster {
  const valid = new Set(speakerSlots(format).map((s) => String(s.index)));
  const out: Roster = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, any>)) {
    if (!valid.has(k) || !v || typeof v !== "object") continue;
    const slotUid = str(v.uid, 64);
    const name = str(v.name, 40);
    if (slotUid && name) out[k] = { uid: slotUid, name };
  }
  return out;
}

function buildSlots(
  format: number,
  roster: Roster,
  opponentMode: string,
  hostSide: number,
) {
  return speakerSlots(format).map((s) => {
    const entry = roster[String(s.index)];
    const isAi = opponentMode === "AI opponent" && s.side !== hostSide;
    return {
      index: s.index,
      role: s.role,
      side: s.side,
      takenByUid: entry?.uid || (isAi ? "ai" : ""),
      takenByName: entry?.name || (isAi ? "AI opponent" : ""),
    };
  });
}

export async function activeRooms(db: DB, meUid: string, q: string) {
  const rows = (
    await db.query(
      `SELECT r.id,r.owner,r.motion,r.format,r.host_side,r.opponent_mode,r.judge_mode,
        r.gov_name,r.opp_name,r.judge_name,r.gov_uid,r.opp_uid,r.judge_uid,r.roster,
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
  return rows.map((r: any) => {
    const roster = parseRoster(r.roster, r.format);
    const slots = buildSlots(r.format, roster, r.opponent_mode, r.host_side);
    return {
      id: r.id,
      motion: r.motion,
      format: r.format,
      host_side: r.host_side,
      opponent_mode: r.opponent_mode,
      judge_mode: r.judge_mode,
      gov_name: r.gov_name,
      opp_name: r.opp_name,
      judge_name: r.judge_name,
      roster,
      slots,
      gov_open:
        r.stage === "Lobby" &&
        slots.some((s) => s.side === 0 && !s.takenByUid),
      opp_open:
        r.stage === "Lobby" &&
        slots.some((s) => s.side === 1 && !s.takenByUid),
      judge_open:
        r.stage === "Lobby" &&
        r.judge_mode !== "AI judge" &&
        !r.judge_uid &&
        r.has_judge_invite,
      stage: r.stage,
      round_id: r.round_id,
      host_name: r.host_name,
      is_mine: r.owner === meUid,
      updated: r.updated,
    };
  });
}

export async function watchRoom(db: DB, req: Request, u: URL) {
  const me = await user(db, req);
  check(me, "Sign in first.", 401);
  const id = u.searchParams.get("id");
  check(uuid(id), "Invalid room.");
  const r = (
    await db.query(
      `SELECT r.id,r.motion,r.format,r.host_side,r.opponent_mode,r.judge_mode,
        r.gov_name,r.opp_name,r.judge_name,r.gov_uid,r.opp_uid,r.judge_uid,r.roster,
        r.stage,r.live_state,r.round_id,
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
    check(
      [0, 1, 2].includes(format) && [0, 1].includes(hostSide),
      "Invalid room setup.",
    );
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
    const rawState =
      d.live_state && typeof d.live_state === "object" ? { ...d.live_state } : {};
    const validSlotSet = new Set(speakerSlots(format).map((s) => String(s.index)));

    const existing = (
      await db.query(
        "SELECT owner,gov_uid,opp_uid,judge_uid,gov_name,opp_name,judge_name,roster FROM rooms WHERE id=$1 FOR UPDATE",
        [id],
      )
    ).rows[0];

    const existingRoster = existing ? parseRoster(existing.roster, format) : {};
    const incomingNames: Record<string, string> =
      rawState.c?.names && typeof rawState.c.names === "object"
        ? { ...rawState.c.names }
        : {};
    const mergedRoster: Roster = {};

    // Always keep speaker slots owned by other debaters untouched.
    for (const [k, entry] of Object.entries(existingRoster)) {
      if (entry.uid !== me.uid) mergedRoster[k] = entry;
    }
    // Host updates open or host-owned slots.
    const incomingRoster = parseRoster(d.roster, format);
    for (const slotIdx of validSlotSet) {
      if (mergedRoster[slotIdx]) continue;
      const inc = incomingRoster[slotIdx];
      const incName = str(incomingNames[slotIdx], 40);
      if (inc && inc.uid === me.uid) {
        mergedRoster[slotIdx] = { uid: me.uid, name: inc.name };
      } else if (incName && (oppMode !== "AI opponent" || Number(slotIdx) % 2 === hostSide)) {
        mergedRoster[slotIdx] = { uid: me.uid, name: incName };
      }
    }
    for (const [k, entry] of Object.entries(mergedRoster)) {
      incomingNames[k] = entry.name;
    }
    if (rawState.c && typeof rawState.c === "object") {
      rawState.c = { ...rawState.c, names: incomingNames };
    }
    rawState.roster = mergedRoster;

    const liveState = JSON.stringify(rawState);
    check(liveState.length <= 120000, "Room state too large.");

    if (existing) {
      check(
        existing.owner === me.uid,
        "Only the room host can update this room.",
        403,
      );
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
        stage === "Lobby" && judgeInvite && !existing.judge_uid
          ? null
          : existing.judge_uid;
      const keepOpp =
        oppMode === "Live opponent" && !(hostSide === 0 ? oppUid : govUid);
      const keepJudge = judgeMode !== "AI judge" && !judgeUid;
      const finalGovName =
        govName ||
        existing.gov_name ||
        Object.entries(mergedRoster).find(([k]) => Number(k) % 2 === 0)?.[1]
          ?.name ||
        "";
      const finalOppName =
        oppName ||
        existing.opp_name ||
        Object.entries(mergedRoster).find(([k]) => Number(k) % 2 === 1)?.[1]
          ?.name ||
        "";
      await db.query(
        `UPDATE rooms SET motion=$2,format=$3,host_side=$4,opponent_mode=$5,judge_mode=$6,
          gov_name=$7,opp_name=$8,judge_name=$9,gov_uid=$10,opp_uid=$11,judge_uid=$12,
          opponent_invite=CASE WHEN $13::text IS NOT NULL THEN $13::text WHEN $18::boolean THEN opponent_invite ELSE NULL END,
          judge_invite=CASE WHEN $14::text IS NOT NULL THEN $14::text WHEN $19::boolean THEN judge_invite ELSE NULL END,
          stage=$15,live_state=$16,round_id=COALESCE($17,round_id),roster=$20::jsonb,updated=now()
         WHERE id=$1`,
        [
          id,
          motion,
          format,
          hostSide,
          oppMode,
          judgeMode,
          finalGovName,
          finalOppName,
          judgeUid ? existing.judge_name || judgeName : judgeName,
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
          JSON.stringify(mergedRoster),
        ],
      );
    } else {
      await db.query(
        `INSERT INTO rooms(id,owner,motion,format,host_side,opponent_mode,judge_mode,gov_name,opp_name,judge_name,gov_uid,opp_uid,opponent_invite,judge_invite,stage,roster,live_state,round_id)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17,$18)`,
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
          JSON.stringify(mergedRoster),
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
    return reply({
      ok: true,
      spectators,
      roster: mergedRoster,
      judge_uid: existing?.judge_uid || null,
      judge_name: existing?.judge_name || judgeName,
    });
  }

  if (task === "roomClose") {
    check(
      me.role === "admin" || me.role === "super",
      "Only an admin or super admin can close a room.",
      403,
    );
    const id = d?.id;
    check(uuid(id), "Invalid room.");
    await db.query("DELETE FROM rooms WHERE id=$1", [id]);
    return reply({ ok: true });
  }

  if (task === "roomJoin") {
    const id = d?.id;
    const rawRole = str(d?.role, 16);
    const role =
      rawRole === "judge" || rawRole === "gov" || rawRole === "opp"
        ? rawRole
        : "opponent";
    check(uuid(id), "Invalid room.");
    const r = (
      await db.query("SELECT * FROM rooms WHERE id=$1 FOR UPDATE", [id])
    ).rows[0];
    check(r, "Debate room not found or already closed.", 404);
    check(r.owner !== me.uid, "You are already hosting this room.");
    check(
      r.stage === "Lobby",
      "This debate has already started. Spectate as audience instead.",
    );

    if (role === "judge") {
      check(
        r.judge_mode !== "AI judge" && r.judge_invite && !r.judge_uid,
        "A judge is already seated in this room.",
        409,
      );
      await db.query(
        "UPDATE rooms SET judge_uid=$2,judge_name=$3,judge_mode='Human judge',judge_invite=NULL,updated=now() WHERE id=$1",
        [id, me.uid, me.display],
      );
      return reply({ invite: r.judge_invite });
    }

    const side: 0 | 1 =
      role === "gov" ? 0 : role === "opp" ? 1 : r.host_side === 0 ? 1 : 0;
    check(
      !(r.opponent_mode === "AI opponent" && side !== r.host_side),
      "AI opponent controls that side.",
      409,
    );

    const roster = parseRoster(r.roster, r.format);
    const sideSlots = speakerSlots(r.format).filter((s) => s.side === side);
    let chosenSlot: number;
    if (d?.slot !== undefined && d?.slot !== null && d?.slot !== "") {
      chosenSlot = Number(d.slot);
      check(
        sideSlots.some((s) => s.index === chosenSlot),
        "Selected speaker role does not belong to that side.",
      );
    } else {
      const firstOpen = sideSlots.find((s) => !roster[String(s.index)]);
      check(firstOpen, "All speaker spots on that side are already taken.", 409);
      chosenSlot = firstOpen.index;
    }

    const slotKey = String(chosenSlot);
    const occupant = roster[slotKey];
    check(
      !occupant || occupant.uid === me.uid,
      "That speaker spot is already taken by another debater.",
      409,
    );

    // Move member out of any earlier spot they held in this room when enrolling cleanly.
    for (const [k, entry] of Object.entries(roster)) {
      if (entry.uid === me.uid) delete roster[k];
    }
    roster[slotKey] = { uid: me.uid, name: me.display };

    const state =
      r.live_state && typeof r.live_state === "object"
        ? { ...r.live_state }
        : {};
    const names: Record<string, string> =
      state.c?.names && typeof state.c.names === "object"
        ? { ...state.c.names }
        : {};
    for (const s of speakerSlots(r.format)) {
      const k = String(s.index);
      if (roster[k]) names[k] = roster[k].name;
      else if (names[k] === me.display) delete names[k];
    }
    if (state.c && typeof state.c === "object") {
      state.c = { ...state.c, names };
    }
    state.roster = roster;

    const takenPrimaryOpp = r.host_side === 0 ? r.opp_uid : r.gov_uid;
    const claimPrimaryOpp =
      side !== r.host_side &&
      r.opponent_mode === "Live opponent" &&
      r.opponent_invite &&
      !takenPrimaryOpp;

    if (claimPrimaryOpp) {
      if (side === 1) {
        await db.query(
          "UPDATE rooms SET opp_uid=$2,opp_name=$3,opponent_invite=NULL,roster=$4::jsonb,live_state=$5,updated=now() WHERE id=$1",
          [id, me.uid, me.display, JSON.stringify(roster), JSON.stringify(state)],
        );
      } else {
        await db.query(
          "UPDATE rooms SET gov_uid=$2,gov_name=$3,opponent_invite=NULL,roster=$4::jsonb,live_state=$5,updated=now() WHERE id=$1",
          [id, me.uid, me.display, JSON.stringify(roster), JSON.stringify(state)],
        );
      }
      return reply({
        invite: `?slot=${chosenSlot}&side=${side}${r.opponent_invite}`,
        slot: chosenSlot,
        side,
      });
    }

    const govName = side === 0 && !r.gov_name ? me.display : r.gov_name;
    const oppName = side === 1 && !r.opp_name ? me.display : r.opp_name;
    await db.query(
      "UPDATE rooms SET gov_name=$2,opp_name=$3,roster=$4::jsonb,live_state=$5,updated=now() WHERE id=$1",
      [id, govName, oppName, JSON.stringify(roster), JSON.stringify(state)],
    );
    return reply({
      memberUrl: `/room?member=${id}&side=${side}&slot=${chosenSlot}`,
      slot: chosenSlot,
      side,
    });
  }

  if (task === "roomSlot") {
    const id = d?.id;
    const slot = Number(d?.slot);
    const label = str(d?.name, 40);
    check(uuid(id), "Invalid room.");
    const r = (
      await db.query("SELECT * FROM rooms WHERE id=$1 FOR UPDATE", [id])
    ).rows[0];
    check(r, "Debate room not found or already closed.", 404);
    check(r.stage === "Lobby", "Speaker spots can only be changed in Lobby.");
    const slotInfo = speakerSlots(r.format).find((s) => s.index === slot);
    check(slotInfo, "Invalid speaker role.");

    const roster = parseRoster(r.roster, r.format);
    const slotKey = String(slot);
    const occupant = roster[slotKey];
    check(
      !occupant || occupant.uid === me.uid,
      "That speaker spot is already taken by another debater.",
      409,
    );

    const isHost = r.owner === me.uid;
    const onSide =
      (isHost && (r.opponent_mode === "Pass the mic" || r.host_side === slotInfo.side)) ||
      (slotInfo.side === 0 && r.gov_uid === me.uid) ||
      (slotInfo.side === 1 && r.opp_uid === me.uid) ||
      Object.entries(roster).some(
        ([k, v]) =>
          v.uid === me.uid && Number(k) % 2 === slotInfo.side,
      );
    check(onSide, "You can only enroll in speaker spots on your own side.", 403);

    const state =
      r.live_state && typeof r.live_state === "object"
        ? { ...r.live_state }
        : {};
    const names: Record<string, string> =
      state.c?.names && typeof state.c.names === "object"
        ? { ...state.c.names }
        : {};

    if (!label) {
      delete roster[slotKey];
      delete names[slotKey];
    } else {
      roster[slotKey] = { uid: me.uid, name: label };
      names[slotKey] = label;
    }
    if (state.c && typeof state.c === "object") {
      state.c = { ...state.c, names };
    }
    state.roster = roster;
    await db.query(
      "UPDATE rooms SET roster=$2::jsonb,live_state=$3,updated=now() WHERE id=$1",
      [id, JSON.stringify(roster), JSON.stringify(state)],
    );
    return reply({ ok: true, roster, names });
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
