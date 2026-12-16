import {
  type DB,
  reply,
  requireThat as check,
  user,
} from "./db";
import { order, speakerSlots } from "../debate";
import { calculate } from "../score";

const str = (v: unknown, n: number) =>
  typeof v === "string" ? v.trim().slice(0, n) : "";
const uuid = (s: unknown) =>
  typeof s === "string" &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s);

export type RosterEntry = { uid: string; name: string };
export type Roster = Record<string, RosterEntry>;

function parseRoster(raw: unknown, format: number): Roster {
  const valid = new Set(speakerSlots(format).map((s) => String(s.index)));
  const out: Roster = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, any>)) {
    if (!valid.has(k) || !v || typeof v !== "object") continue;
    const uid = str(v.uid, 64);
    const name = str(v.name, 40);
    if (uid && name) out[k] = { uid, name };
  }
  return out;
}

function parseUidList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const s = str(item, 64);
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}

function namesFromRoster(roster: Roster): Record<string, string> {
  const names: Record<string, string> = {};
  for (const [k, v] of Object.entries(roster)) {
    if (v?.name) names[k] = v.name;
  }
  return names;
}

function sideSummary(roster: Roster, side: 0 | 1): string {
  const list = Object.entries(roster)
    .filter(([k]) => Number(k) % 2 === side)
    .map(([, v]) => v.name);
  return Array.from(new Set(list)).join(", ").slice(0, 60);
}

function buildSlots(format: number, roster: Roster) {
  return speakerSlots(format).map((slot) => {
    const entry = roster[String(slot.index)];
    return {
      index: slot.index,
      role: slot.role,
      side: slot.side,
      takenByUid: entry?.uid || null,
      takenByName: entry?.name || "",
    };
  });
}

function isAdminRole(role?: string) {
  return role === "admin" || role === "super";
}

function canControlRoom(
  room: { owner: string; judge_uid: string | null },
  me: { uid: string; role: string },
) {
  if (isAdminRole(me.role)) return true;
  if (room.judge_uid) return room.judge_uid === me.uid;
  return room.owner === me.uid;
}

function canCloseRoom(
  room: { judge_uid: string | null },
  me: { uid: string; role: string },
) {
  return isAdminRole(me.role) || room.judge_uid === me.uid;
}

function ensureLiveState(r: any, roster: Roster) {
  const base =
    r.live_state && typeof r.live_state === "object"
      ? { ...r.live_state }
      : {};
  const c =
    base.c && typeof base.c === "object"
      ? { ...base.c }
      : {
          m: 0,
          f: r.format,
          seconds: 120,
          side: r.host_side ?? 0,
          opponent: "Live opponent",
          judge: "Human judge",
          cloud: false,
        };
  c.opponent = "Live opponent";
  c.judge = "Human judge";
  c.f = r.format;
  c.names = namesFromRoster(roster);
  base.c = c;
  base.roster = roster;
  base.phase = base.phase || (r.stage === "Complete" ? "Complete" : r.stage === "Live" ? "Ready" : "Lobby");
  base.i = Number.isInteger(base.i) ? base.i : 0;
  base.end = Number(base.end || 0);
  base.started = Number(base.started || 0);
  base.log = Array.isArray(base.log) ? base.log : [];
  base.points = Array.isArray(base.points) && base.points.length === 2 ? base.points : [0, 0];
  base.poi = typeof base.poi === "string" ? base.poi : "";
  base.until = Number(base.until || 0);
  base.reaction = typeof base.reaction === "string" ? base.reaction : "";
  base.highlights = Array.isArray(base.highlights) ? base.highlights : [];
  base.verdict = typeof base.verdict === "string" ? base.verdict : "";
  base.peerMuteSeq =
    base.peerMuteSeq && typeof base.peerMuteSeq === "object"
      ? { ...base.peerMuteSeq }
      : {};
  return base;
}

function advanceExpiredTimers(state: any, format: number, now: number): boolean {
  let changed = false;
  if (state.phase === "Prep" && state.end > 0 && now >= state.end) {
    state.phase = "Ready";
    state.end = 0;
    changed = true;
  } else if (state.phase === "Speaking" && state.end > 0 && now >= state.end) {
    const turns = order(format, Number(state.c?.seconds || 120));
    const turn = turns[state.i];
    if (turn) {
      const elapsed = state.started
        ? Math.max(1, Math.min(turn.duration, Math.ceil((now - state.started) / 1000)))
        : turn.duration;
      const speakerName =
        state.c?.names?.[String(state.i)] ||
        (turn.role.includes("reply")
          ? state.c?.names?.[String(turn.side)] ||
            state.c?.names?.[String(turn.side + 2)] ||
            ""
          : "");
      state.log = [
        ...state.log,
        {
          role: turn.role,
          team: turn.team,
          side: turn.side,
          seconds: elapsed,
          text: "",
          speaker: speakerName || turn.team,
          highlights: state.highlights || [],
        },
      ];
    }
    state.poi = "";
    state.highlights = [];
    state.end = 0;
    state.started = 0;
    if (state.i + 1 < turns.length) {
      state.i = state.i + 1;
      state.phase = "Ready";
    } else {
      state.phase = "Review";
    }
    changed = true;
  } else if (state.poi === "accepted" && state.until > 0 && now >= state.until) {
    state.poi = "";
    state.until = 0;
    changed = true;
  }
  return changed;
}

export async function activeRooms(
  db: DB,
  me: { uid: string; role: string } | null,
  q = "",
) {
  const now = Date.now();
  const needle = q.trim().toLowerCase();
  const rows = (
    await db.query(
      `SELECT r.id,r.owner,r.motion,r.format,r.host_side,r.opponent_mode,r.judge_mode,
              r.gov_name,r.opp_name,r.judge_name,r.gov_uid,r.opp_uid,r.judge_uid,
              r.stage,r.roster,r.kicked,r.spectator_uids,r.host_participates,r.round_id,r.updated,
              m.display AS host_name,
              (SELECT COUNT(*)::int FROM room_peers p WHERE p.room_id=r.id AND p.seen > $1) AS peer_count
       FROM rooms r
       LEFT JOIN members m ON m.uid=r.owner
       WHERE ((r.stage='Lobby' AND r.updated > now() - interval '6 hours')
          OR (r.stage='Live' AND r.updated > now() - interval '4 hours'))
         AND ($2='' OR position($2 in lower(concat_ws(' ',r.motion,r.gov_name,r.opp_name,r.judge_name,m.display)))>0)
       ORDER BY (r.stage='Live') DESC, r.updated DESC
       LIMIT 32`,
      [now - 15000, needle],
    )
  ).rows;

  return rows.map((r: any) => {
    const roster = parseRoster(r.roster, r.format);
    const kicked = parseUidList(r.kicked);
    const slots = buildSlots(r.format, roster);
    const govSlots = slots.filter((s) => s.side === 0);
    const oppSlots = slots.filter((s) => s.side === 1);
    const mySlots = me
      ? slots.filter((s) => s.takenByUid === me.uid).map((s) => s.index)
      : [];
    const isJudge = !!(me && r.judge_uid === me.uid);
    const isSeated = !!(me && (mySlots.length > 0 || isJudge));
    const isKicked = !!(me && kicked.includes(me.uid));
    return {
      id: r.id,
      motion: r.motion,
      format: r.format,
      host_side: r.host_side,
      opponent_mode: "Live opponent",
      judge_mode: "Human judge",
      host_name: r.host_name || "IUBDC",
      host_participates: r.host_participates !== false,
      gov_name: sideSummary(roster, 0) || r.gov_name,
      opp_name: sideSummary(roster, 1) || r.opp_name,
      judge_name: r.judge_name || "",
      stage: r.stage,
      round_id: r.round_id,
      updated: r.updated,
      peer_count: Number(r.peer_count || 0),
      slots,
      is_mine: !!(me && r.owner === me.uid),
      is_judge: isJudge,
      is_seated: isSeated,
      is_kicked: isKicked,
      my_slots: mySlots,
      can_close: !!(me && canCloseRoom(r, me)),
      gov_open: r.stage === "Lobby" && !isKicked && govSlots.some((s) => !s.takenByUid),
      opp_open: r.stage === "Lobby" && !isKicked && oppSlots.some((s) => !s.takenByUid),
      judge_open: !isKicked && !r.judge_uid,
    };
  });
}

export async function watchRoom(db: DB, req: Request, u: URL) {
  const me = await user(db, req);
  check(me, "Sign in to view live debates.", 401);
  const id = u.searchParams.get("id");
  check(uuid(id), "Invalid room.");
  const r = (
    await db.query(
      `SELECT r.id,r.owner,r.motion,r.format,r.host_side,r.gov_name,r.opp_name,r.judge_name,
              r.judge_uid,r.stage,r.roster,r.live_state,r.round_id,r.mute_seq,r.mute_locked,
              r.kicked,r.spectator_uids,r.host_participates,r.updated,m.display AS host_name
       FROM rooms r LEFT JOIN members m ON m.uid=r.owner WHERE r.id=$1`,
      [id],
    )
  ).rows[0];
  check(r, "Debate room has closed.", 404);
  const kicked = parseUidList(r.kicked);
  check(!kicked.includes(me.uid), "You were removed from this debate room.", 403);
  const roster = parseRoster(r.roster, r.format);
  const liveState = ensureLiveState(r, roster);
  return reply({
    room: {
      ...r,
      roster,
      live_state: liveState,
      slots: buildSlots(r.format, roster),
    },
  });
}

export async function roomAction(db: DB, req: Request, task: string, d: any) {
  const me = await user(db, req);
  check(me, "Sign in first.", 401);
  const now = Date.now();

  if (task === "roomCreate" || task === "roomOpen") {
    const id = uuid(d?.id) ? d.id : crypto.randomUUID();
    const motion = str(d?.motion, 260) || "Club debate round";
    const format = Number(d?.format);
    check([0, 1, 2].includes(format), "Invalid format.");
    const seconds = Math.max(
      60,
      Math.min(600, Number(d?.seconds || (format === 0 ? 120 : 420))),
    );
    const hostSide = d?.host_side === 1 || d?.side === 1 ? 1 : 0;
    const rawJoinMode = str(d?.joinMode, 20);
    const joinMode: "speaker" | "judge" | "observer" =
      rawJoinMode === "observer" && isAdminRole(me.role)
        ? "observer"
        : rawJoinMode === "judge"
          ? "judge"
          : "speaker";
    const displayName = str(d?.displayName || d?.name, 40) || me.display;
    const roster: Roster = {};
    let judgeUid: string | null = null;
    let judgeName = "";

    if (joinMode === "speaker") {
      const validSideSlots = speakerSlots(format).filter(
        (s) => s.side === hostSide,
      );
      const requestedSlot =
        d?.slot !== undefined && d?.slot !== null && d?.slot !== ""
          ? Number(d.slot)
          : validSideSlots[0]?.index ?? hostSide;
      const chosenSlot = validSideSlots.some((s) => s.index === requestedSlot)
        ? requestedSlot
        : validSideSlots[0]?.index ?? hostSide;
      roster[String(chosenSlot)] = { uid: me.uid, name: displayName };
      if (d?.secondSlot !== undefined && d?.secondSlot !== null && d?.secondSlot !== "") {
        const second = Number(d.secondSlot);
        if (
          second !== chosenSlot &&
          validSideSlots.some((s) => s.index === second)
        ) {
          roster[String(second)] = { uid: me.uid, name: displayName };
        }
      }
    } else if (joinMode === "judge") {
      judgeUid = me.uid;
      judgeName = displayName;
    }

    const liveState = {
      phase: "Lobby",
      i: 0,
      end: 0,
      started: 0,
      prep: !!d?.prep,
      c: {
        m: Number(d?.m || 0),
        f: format,
        seconds,
        side: hostSide,
        opponent: "Live opponent",
        judge: "Human judge",
        cloud: false,
        selected: d?.selected && typeof d.selected === "object" ? d.selected : undefined,
        fixture: str(d?.fixture, 64) || undefined,
        names: namesFromRoster(roster),
      },
      log: [],
      verdict: "",
      ballot: undefined,
      poi: "",
      until: 0,
      points: [0, 0],
      reaction: "",
      highlights: [],
      roster,
      peerMuteSeq: {},
    };

    await db.query(
      `INSERT INTO rooms(
        id,owner,motion,format,host_side,opponent_mode,judge_mode,
        gov_name,opp_name,judge_name,gov_uid,opp_uid,judge_uid,
        stage,roster,live_state,host_participates
      ) VALUES($1,$2,$3,$4,$5,'Live opponent','Human judge',$6,$7,$8,$9,$10,$11,'Lobby',$12::jsonb,$13::jsonb,$14)
      ON CONFLICT (id) DO NOTHING`,
      [
        id,
        me.uid,
        motion,
        format,
        hostSide,
        sideSummary(roster, 0),
        sideSummary(roster, 1),
        judgeName,
        joinMode === "speaker" && hostSide === 0 ? me.uid : null,
        joinMode === "speaker" && hostSide === 1 ? me.uid : null,
        judgeUid,
        JSON.stringify(roster),
        JSON.stringify(liveState),
        joinMode !== "observer",
      ],
    );
    return reply({ ok: true, id, roomUrl: "/room?room=" + id });
  }

  if (task === "roomClose") {
    const id = d?.id;
    check(uuid(id), "Invalid room.");
    const r = (
      await db.query("SELECT id,judge_uid FROM rooms WHERE id=$1 FOR UPDATE", [id])
    ).rows[0];
    if (!r) return reply({ ok: true });
    check(
      canCloseRoom(r, me),
      "Only the Judge, an Admin, or Super Admin can close a room.",
      403,
    );
    await db.query("DELETE FROM rooms WHERE id=$1", [id]);
    return reply({ ok: true });
  }

  if (task === "roomJoin") {
    const id = d?.id;
    const rawRole = str(d?.role, 16);
    const role = ["gov", "opp", "judge", "admin", "audience"].includes(rawRole)
      ? rawRole
      : "audience";
    check(uuid(id), "Invalid room.");
    const r = (
      await db.query("SELECT * FROM rooms WHERE id=$1 FOR UPDATE", [id])
    ).rows[0];
    check(r, "Debate room not found or already closed.", 404);
    const kicked = parseUidList(r.kicked);
    check(
      !kicked.includes(me.uid),
      "You were removed from this debate room.",
      403,
    );
    const spectators = parseUidList(r.spectator_uids);

    if (role === "audience") {
      return reply({ roomUrl: `/room?room=${id}&watch=1` });
    }

    if (role === "admin") {
      check(
        isAdminRole(me.role),
        "Only an Admin or Super Admin can join as Moderator.",
        403,
      );
      const nextSpectators = spectators.filter((u) => u !== me.uid);
      if (nextSpectators.length !== spectators.length) {
        await db.query(
          "UPDATE rooms SET spectator_uids=$2::jsonb,updated=now() WHERE id=$1",
          [id, JSON.stringify(nextSpectators)],
        );
      }
      return reply({ roomUrl: `/room?room=${id}` });
    }

    const roster = parseRoster(r.roster, r.format);
    const state = ensureLiveState(r, roster);

    if (role === "judge") {
      check(
        !spectators.includes(me.uid) || isAdminRole(me.role),
        "The judge moved you to audience mode.",
        403,
      );
      check(
        !r.judge_uid || r.judge_uid === me.uid,
        "A judge is already seated in this room.",
        409,
      );
      // Vacate any speaker seats this user held when becoming judge.
      for (const [k, entry] of Object.entries(roster)) {
        if (entry.uid === me.uid) delete roster[k];
      }
      state.c.names = namesFromRoster(roster);
      state.roster = roster;
      const nextSpectators = spectators.filter((u) => u !== me.uid);
      await db.query(
        `UPDATE rooms SET judge_uid=$2,judge_name=$3,judge_mode='Human judge',
          roster=$4::jsonb,live_state=$5::jsonb,gov_name=$6,opp_name=$7,
          spectator_uids=$8::jsonb,updated=now() WHERE id=$1`,
        [
          id,
          me.uid,
          me.display,
          JSON.stringify(roster),
          JSON.stringify(state),
          sideSummary(roster, 0),
          sideSummary(roster, 1),
          JSON.stringify(nextSpectators),
        ],
      );
      return reply({ roomUrl: `/room?room=${id}`, role: "judge" });
    }

    // Joining as Government or Opposition speaker
    check(
      r.stage === "Lobby",
      "This debate has already started. Spectate as audience instead.",
    );
    check(
      !spectators.includes(me.uid) || isAdminRole(me.role),
      "The judge moved you to audience spectate mode.",
      403,
    );
    check(
      r.judge_uid !== me.uid,
      "Step down from the judge seat first to join a speaker bench.",
    );

    const side: 0 | 1 = role === "gov" ? 0 : 1;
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
      check(
        firstOpen,
        "All speaker spots on that side are already taken.",
        409,
      );
      chosenSlot = firstOpen.index;
    }

    const slotKey = String(chosenSlot);
    const occupant = roster[slotKey];
    check(
      !occupant || occupant.uid === me.uid,
      "That speaker spot is already taken by another debater.",
      409,
    );

    // Clear any seats on the opposite side when joining this side.
    for (const [k, entry] of Object.entries(roster)) {
      if (entry.uid === me.uid && Number(k) % 2 !== side) {
        delete roster[k];
      }
    }
    const myCount = Object.entries(roster).filter(
      ([k, entry]) => entry.uid === me.uid && k !== slotKey,
    ).length;
    check(
      myCount < 2,
      "You can hold at most 2 speaker positions. Leave a seat first to switch.",
      409,
    );

    roster[slotKey] = { uid: me.uid, name: me.display };
    state.c.names = namesFromRoster(roster);
    state.roster = roster;

    await db.query(
      `UPDATE rooms SET gov_name=$2,opp_name=$3,roster=$4::jsonb,live_state=$5::jsonb,updated=now()
       WHERE id=$1`,
      [
        id,
        sideSummary(roster, 0),
        sideSummary(roster, 1),
        JSON.stringify(roster),
        JSON.stringify(state),
      ],
    );
    return reply({
      roomUrl: `/room?room=${id}`,
      slot: chosenSlot,
      side,
    });
  }

  if (task === "roomSlot") {
    const id = d?.id;
    const slot = Number(d?.slot);
    const act = str(d?.action, 16);
    const label = act === "leave" ? "" : str(d?.name ?? me.display, 40);
    check(uuid(id), "Invalid room.");
    const r = (
      await db.query("SELECT * FROM rooms WHERE id=$1 FOR UPDATE", [id])
    ).rows[0];
    check(r, "Debate room not found or already closed.", 404);
    const kicked = parseUidList(r.kicked);
    check(!kicked.includes(me.uid), "You were removed from this room.", 403);
    check(r.stage === "Lobby", "Speaker seats can only be changed in Lobby.");

    const slotInfo = speakerSlots(r.format).find((s) => s.index === slot);
    check(slotInfo, "Invalid speaker position.");

    const roster = parseRoster(r.roster, r.format);
    const slotKey = String(slot);
    const occupant = roster[slotKey];
    const ctrl = canControlRoom(r, me);

    if (!label || act === "leave") {
      check(
        !occupant || occupant.uid === me.uid || ctrl,
        "You can only leave your own speaker seat.",
        403,
      );
      delete roster[slotKey];
    } else {
      const spectators = parseUidList(r.spectator_uids);
      check(
        !spectators.includes(me.uid) || isAdminRole(me.role),
        "The judge moved you to audience spectate mode.",
        403,
      );
      check(
        r.judge_uid !== me.uid,
        "Step down from the judge seat before taking a speaker position.",
      );
      check(
        !occupant || occupant.uid === me.uid,
        "That speaker spot is already taken by another debater.",
        409,
      );
      const myEntries = Object.entries(roster).filter(
        ([k, v]) => v.uid === me.uid && k !== slotKey,
      );
      const otherSide = myEntries.some(([k]) => Number(k) % 2 !== slotInfo.side);
      check(
        !otherSide,
        "Leave your seat on the other bench before switching sides.",
        409,
      );
      check(
        myEntries.length < 2,
        "You can choose at most 2 speaker positions. Leave a seat first to switch.",
        409,
      );
      roster[slotKey] = { uid: me.uid, name: label };
    }

    const state = ensureLiveState(r, roster);
    await db.query(
      "UPDATE rooms SET gov_name=$2,opp_name=$3,roster=$4::jsonb,live_state=$5::jsonb,updated=now() WHERE id=$1",
      [
        id,
        sideSummary(roster, 0),
        sideSummary(roster, 1),
        JSON.stringify(roster),
        JSON.stringify(state),
      ],
    );
    return reply({ ok: true, roster, names: state.c.names });
  }

  if (task === "roomControl") {
    const id = d?.id;
    const cmd = str(d?.cmd, 32);
    check(uuid(id), "Invalid room.");
    const r = (
      await db.query("SELECT * FROM rooms WHERE id=$1 FOR UPDATE", [id])
    ).rows[0];
    check(r, "Debate room not found or already closed.", 404);
    const kicked = parseUidList(r.kicked);
    check(!kicked.includes(me.uid), "You were removed from this room.", 403);

    const roster = parseRoster(r.roster, r.format);
    const state = ensureLiveState(r, roster);
    let spectators = parseUidList(r.spectator_uids);
    const isAdmin = isAdminRole(me.role);
    const isJudge = r.judge_uid === me.uid;
    const ctrl = canControlRoom(r, me);

    if (cmd === "claimJudge") {
      check(
        !spectators.includes(me.uid) || isAdmin,
        "The judge moved you to audience spectate mode.",
        403,
      );
      check(
        !r.judge_uid || r.judge_uid === me.uid,
        "A judge is already seated in this room.",
        409,
      );
      for (const [k, entry] of Object.entries(roster)) {
        if (entry.uid === me.uid) delete roster[k];
      }
      spectators = spectators.filter((u) => u !== me.uid);
      state.c.names = namesFromRoster(roster);
      state.roster = roster;
      await db.query(
        `UPDATE rooms SET judge_uid=$2,judge_name=$3,roster=$4::jsonb,live_state=$5::jsonb,
          gov_name=$6,opp_name=$7,spectator_uids=$8::jsonb,updated=now() WHERE id=$1`,
        [
          id,
          me.uid,
          me.display,
          JSON.stringify(roster),
          JSON.stringify(state),
          sideSummary(roster, 0),
          sideSummary(roster, 1),
          JSON.stringify(spectators),
        ],
      );
      return reply({ ok: true });
    }

    if (cmd === "leaveJudge") {
      check(isJudge || isAdmin, "Only the judge or an admin can vacate the judge seat.", 403);
      await db.query(
        "UPDATE rooms SET judge_uid=NULL,judge_name='',updated=now() WHERE id=$1",
        [id],
      );
      return reply({ ok: true });
    }

    if (cmd === "poi") {
      check(state.phase === "Speaking", "Points of information are only available during a speech.");
      const turns = order(r.format, Number(state.c?.seconds || 120));
      const turn = turns[state.i];
      check(turn && turn.poi, "POIs are not open for this speech.");
      const remaining = Math.max(0, Math.ceil((state.end - now) / 1000));
      check(remaining > 60 && remaining <= 360, "Protected time — POIs are closed.");
      const poiAction = str(d?.poiAction, 16);
      const mySideEntry = Object.entries(roster).find(([, v]) => v.uid === me.uid);
      const mySide = mySideEntry ? Number(mySideEntry[0]) % 2 : -1;
      if (poiAction === "offer") {
        check(mySide !== -1 && mySide !== turn.side, "Only the opposing bench can offer a POI.");
        if (!state.poi) state.poi = "offered";
      } else if (poiAction === "accept" || poiAction === "decline") {
        check(
          ctrl || mySide === turn.side,
          "Only the speaking bench or judge can respond to a POI.",
          403,
        );
        if (state.poi === "offered") {
          state.poi = poiAction === "accept" ? "accepted" : "";
          state.until = poiAction === "accept" ? now + 15000 : 0;
        }
      }
      await db.query(
        "UPDATE rooms SET live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
      return reply({ ok: true });
    }

    if (cmd === "endSpeech") {
      const currentSpeakerUid = roster[String(state.i)]?.uid;
      check(
        ctrl || currentSpeakerUid === me.uid,
        "Only the Judge, Admin, or current speaker can end this speech.",
        403,
      );
      check(state.phase === "Speaking", "No speech is currently active.");
      const turns = order(r.format, Number(state.c?.seconds || 120));
      const turn = turns[state.i];
      const elapsed = state.started
        ? Math.max(1, Math.ceil((now - state.started) / 1000))
        : 1;
      const speakerName =
        state.c?.names?.[String(state.i)] ||
        (turn.role.includes("reply")
          ? state.c?.names?.[String(turn.side)] ||
            state.c?.names?.[String(turn.side + 2)] ||
            ""
          : "");
      state.log = [
        ...state.log,
        {
          role: turn.role,
          team: turn.team,
          side: turn.side,
          seconds: elapsed,
          text: "",
          speaker: speakerName || turn.team,
          highlights: state.highlights || [],
        },
      ];
      state.poi = "";
      state.until = 0;
      state.highlights = [];
      state.started = 0;
      state.end = 0;
      if (state.i + 1 < turns.length) {
        state.i += 1;
        state.phase = "Ready";
      } else {
        state.phase = "Review";
      }
      if (r.round_id) {
        await db.query(
          "UPDATE rounds SET log=$2::jsonb,updated=now() WHERE id=$1",
          [r.round_id, JSON.stringify(state.log)],
        );
      }
      await db.query(
        "UPDATE rooms SET live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
      return reply({ ok: true });
    }

    // All remaining control commands require Judge (once joined), Admin, Super Admin, or pre-Judge Owner
    check(
      ctrl,
      r.judge_uid
        ? "Only the Judge, an Admin, or Super Admin can control this room."
        : "Only the room host, Judge, or an Admin can control this room.",
      403,
    );

    if (cmd === "startDebate") {
      check(state.phase === "Lobby", "Debate has already started.");
      const turns = order(r.format, Number(state.c?.seconds || 120));
      const usePrep = !!d?.prep && r.format > 0;
      let roundId = r.round_id as string | null;
      if (!roundId) {
        roundId = crypto.randomUUID();
        const speakers = turns.map((t, idx) => state.c?.names?.[String(idx)] || t.team);
        await db.query(
          `INSERT INTO rounds(id,owner,motion,format,judge,speakers,state)
           VALUES($1,$2,$3,$4,$5,$6::jsonb,'Live')`,
          [
            roundId,
            r.owner,
            r.motion,
            r.format,
            r.judge_name || "Human judge",
            JSON.stringify(speakers),
          ],
        );
      }
      state.id = roundId;
      state.i = 0;
      state.log = [];
      state.points = [0, 0];
      state.reaction = "";
      state.verdict = "";
      state.ballot = undefined;
      state.poi = "";
      state.until = 0;
      state.highlights = [];
      if (usePrep) {
        state.phase = "Prep";
        state.started = now;
        state.end = now + (r.format === 1 ? 1800 : 900) * 1000;
      } else {
        state.phase = "Speaking";
        state.started = now;
        state.end = now + turns[0].duration * 1000;
      }
      await db.query(
        "UPDATE rooms SET stage='Live',round_id=$2,live_state=$3::jsonb,updated=now() WHERE id=$1",
        [id, roundId, JSON.stringify(state)],
      );
      return reply({ ok: true });
    }

    if (cmd === "beginSpeech") {
      check(
        state.phase === "Ready" || state.phase === "Prep",
        "Cannot start speech in this phase.",
      );
      const turns = order(r.format, Number(state.c?.seconds || 120));
      const turn = turns[state.i];
      check(turn, "No remaining speeches.");
      state.phase = "Speaking";
      state.started = now;
      state.end = now + turn.duration * 1000;
      state.poi = "";
      state.until = 0;
      state.highlights = [];
      await db.query(
        "UPDATE rooms SET stage='Live',live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
      return reply({ ok: true });
    }

    if (cmd === "finishEarly") {
      check(
        state.phase !== "Lobby" && state.phase !== "Complete",
        "Round is not in progress.",
      );
      if (state.phase === "Speaking") {
        const turns = order(r.format, Number(state.c?.seconds || 120));
        const turn = turns[state.i];
        if (turn) {
          const elapsed = state.started
            ? Math.max(1, Math.ceil((now - state.started) / 1000))
            : 1;
          state.log = [
            ...state.log,
            {
              role: turn.role,
              team: turn.team,
              side: turn.side,
              seconds: elapsed,
              text: "",
              speaker: state.c?.names?.[String(state.i)] || turn.team,
              highlights: state.highlights || [],
            },
          ];
        }
      }
      state.phase = "Review";
      state.end = 0;
      state.started = 0;
      state.poi = "";
      if (r.round_id) {
        await db.query(
          "UPDATE rounds SET log=$2::jsonb,updated=now() WHERE id=$1",
          [r.round_id, JSON.stringify(state.log)],
        );
      }
      await db.query(
        "UPDATE rooms SET live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
      return reply({ ok: true });
    }

    if (cmd === "submitBallot") {
      check(
        state.phase === "Review" || state.phase === "Complete",
        "Ballot can be submitted during round review.",
      );
      const b = calculate(r.format, d?.ballot);
      state.ballot = b;
      state.verdict = b.winner + " wins. " + b.reason;
      state.phase = "Complete";
      state.end = 0;
      if (r.round_id) {
        await db.query(
          `UPDATE rounds SET log=$2::jsonb,verdict=$3,ballot=$4::jsonb,state='Closed',updated=now()
           WHERE id=$1`,
          [r.round_id, JSON.stringify(state.log), state.verdict, JSON.stringify(b)],
        );
      }
      await db.query(
        "UPDATE rooms SET stage='Complete',live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
      return reply({ ok: true });
    }

    if (cmd === "forceMuteAll") {
      const nextLock =
        typeof d?.lock === "boolean" ? d.lock : Boolean(r.mute_locked);
      await db.query(
        "UPDATE rooms SET mute_seq=mute_seq+1,mute_locked=$2,updated=now() WHERE id=$1",
        [id, nextLock],
      );
      await db.query(
        `UPDATE room_peers SET mic=false
         WHERE room_id=$1 AND club_role='member' AND ($2::text IS NULL OR uid<>$2)`,
        [id, r.judge_uid || null],
      );
      return reply({ ok: true });
    }

    if (cmd === "toggleMuteLock") {
      const nextLock = !Boolean(r.mute_locked);
      await db.query(
        `UPDATE rooms SET mute_locked=$2,mute_seq=CASE WHEN $2 THEN mute_seq+1 ELSE mute_seq END,updated=now() WHERE id=$1`,
        [id, nextLock],
      );
      if (nextLock) {
        await db.query(
          `UPDATE room_peers SET mic=false
           WHERE room_id=$1 AND club_role='member' AND ($2::text IS NULL OR uid<>$2)`,
          [id, r.judge_uid || null],
        );
      }
      return reply({ ok: true, mute_locked: nextLock });
    }

    if (cmd === "mutePeer") {
      const targetUid = str(d?.targetUid, 64);
      check(targetUid, "Choose a participant.");
      const target = (
        await db.query("SELECT role FROM members WHERE uid=$1", [targetUid])
      ).rows[0];
      check(
        !isAdminRole(target?.role) || isAdmin,
        "Cannot mute an Admin or Super Admin.",
        403,
      );
      state.peerMuteSeq[targetUid] = Number(state.peerMuteSeq[targetUid] || 0) + 1;
      await db.query(
        "UPDATE rooms SET live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
      await db.query(
        "UPDATE room_peers SET mic=false WHERE room_id=$1 AND uid=$2",
        [id, targetUid],
      );
      return reply({ ok: true });
    }

    if (cmd === "swapSlots") {
      const slotA = Number(d?.slotA);
      const slotB = Number(d?.slotB);
      const valid = new Set(speakerSlots(r.format).map((s) => s.index));
      check(valid.has(slotA) && valid.has(slotB) && slotA !== slotB, "Select two different speaker seats to swap.");
      const keyA = String(slotA);
      const keyB = String(slotB);
      const valA = roster[keyA];
      const valB = roster[keyB];
      if (valB) roster[keyA] = valB;
      else delete roster[keyA];
      if (valA) roster[keyB] = valA;
      else delete roster[keyB];

      state.c.names = namesFromRoster(roster);
      state.roster = roster;
      await db.query(
        "UPDATE rooms SET gov_name=$2,opp_name=$3,roster=$4::jsonb,live_state=$5::jsonb,updated=now() WHERE id=$1",
        [
          id,
          sideSummary(roster, 0),
          sideSummary(roster, 1),
          JSON.stringify(roster),
          JSON.stringify(state),
        ],
      );
      return reply({ ok: true, roster });
    }

    if (cmd === "swapBenches") {
      const slots = speakerSlots(r.format);
      const nextRoster: Roster = {};
      for (const s of slots) {
        const pairIndex = s.side === 0 ? s.index + 1 : s.index - 1;
        const entry = roster[String(s.index)];
        if (entry) nextRoster[String(pairIndex)] = entry;
      }
      const nextState = ensureLiveState(r, nextRoster);
      await db.query(
        "UPDATE rooms SET gov_name=$2,opp_name=$3,roster=$4::jsonb,live_state=$5::jsonb,updated=now() WHERE id=$1",
        [
          id,
          sideSummary(nextRoster, 0),
          sideSummary(nextRoster, 1),
          JSON.stringify(nextRoster),
          JSON.stringify(nextState),
        ],
      );
      return reply({ ok: true, roster: nextRoster });
    }

    if (cmd === "assignSlot") {
      const slot = Number(d?.slot);
      const targetUid = str(d?.targetUid, 64);
      const valid = speakerSlots(r.format).some((s) => s.index === slot);
      check(valid, "Invalid speaker seat.");
      if (!targetUid) {
        delete roster[String(slot)];
      } else {
        const m = (
          await db.query("SELECT uid,display FROM members WHERE uid=$1", [targetUid])
        ).rows[0];
        check(m, "Member not found.", 404);
        roster[String(slot)] = { uid: m.uid, name: m.display };
        spectators = spectators.filter((u) => u !== m.uid);
        if (r.judge_uid === m.uid) {
          await db.query("UPDATE rooms SET judge_uid=NULL,judge_name='' WHERE id=$1", [id]);
        }
      }
      state.c.names = namesFromRoster(roster);
      state.roster = roster;
      await db.query(
        "UPDATE rooms SET gov_name=$2,opp_name=$3,roster=$4::jsonb,live_state=$5::jsonb,spectator_uids=$6::jsonb,updated=now() WHERE id=$1",
        [
          id,
          sideSummary(roster, 0),
          sideSummary(roster, 1),
          JSON.stringify(roster),
          JSON.stringify(state),
          JSON.stringify(spectators),
        ],
      );
      return reply({ ok: true, roster });
    }

    if (cmd === "moveToSpectate") {
      const targetUid = str(d?.targetUid, 64);
      check(targetUid && targetUid !== me.uid, "Choose another participant.");
      const target = (
        await db.query("SELECT role FROM members WHERE uid=$1", [targetUid])
      ).rows[0];
      check(
        !isAdminRole(target?.role) || me.role === "super",
        "Cannot move an Admin or Super Admin to spectate.",
        403,
      );
      for (const [k, entry] of Object.entries(roster)) {
        if (entry.uid === targetUid) delete roster[k];
      }
      if (!spectators.includes(targetUid)) spectators.push(targetUid);
      state.c.names = namesFromRoster(roster);
      state.roster = roster;
      const clearJudge = r.judge_uid === targetUid;
      await db.query(
        `UPDATE rooms SET gov_name=$2,opp_name=$3,roster=$4::jsonb,live_state=$5::jsonb,
          spectator_uids=$6::jsonb,
          judge_uid=CASE WHEN $7 THEN NULL ELSE judge_uid END,
          judge_name=CASE WHEN $7 THEN '' ELSE judge_name END,
          updated=now() WHERE id=$1`,
        [
          id,
          sideSummary(roster, 0),
          sideSummary(roster, 1),
          JSON.stringify(roster),
          JSON.stringify(state),
          JSON.stringify(spectators),
          clearJudge,
        ],
      );
      await db.query(
        "UPDATE room_peers SET room_role='audience',mic=false,cam=false WHERE room_id=$1 AND uid=$2",
        [id, targetUid],
      );
      return reply({ ok: true });
    }

    if (cmd === "allowSpeak") {
      const targetUid = str(d?.targetUid, 64);
      check(targetUid, "Choose a participant.");
      spectators = spectators.filter((u) => u !== targetUid);
      await db.query(
        "UPDATE rooms SET spectator_uids=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(spectators)],
      );
      return reply({ ok: true });
    }

    if (cmd === "kick") {
      const targetUid = str(d?.targetUid, 64);
      check(targetUid && targetUid !== me.uid, "Choose another participant to remove.");
      const target = (
        await db.query("SELECT role FROM members WHERE uid=$1", [targetUid])
      ).rows[0];
      check(
        !isAdminRole(target?.role) || (me.role === "super" && target?.role !== "super"),
        "Cannot kick an Admin or Super Admin.",
        403,
      );
      for (const [k, entry] of Object.entries(roster)) {
        if (entry.uid === targetUid) delete roster[k];
      }
      const nextKicked = kicked.includes(targetUid) ? kicked : [...kicked, targetUid];
      spectators = spectators.filter((u) => u !== targetUid);
      state.c.names = namesFromRoster(roster);
      state.roster = roster;
      const clearJudge = r.judge_uid === targetUid;
      await db.query(
        `UPDATE rooms SET gov_name=$2,opp_name=$3,roster=$4::jsonb,live_state=$5::jsonb,
          kicked=$6::jsonb,spectator_uids=$7::jsonb,
          judge_uid=CASE WHEN $8 THEN NULL ELSE judge_uid END,
          judge_name=CASE WHEN $8 THEN '' ELSE judge_name END,
          updated=now() WHERE id=$1`,
        [
          id,
          sideSummary(roster, 0),
          sideSummary(roster, 1),
          JSON.stringify(roster),
          JSON.stringify(state),
          JSON.stringify(nextKicked),
          JSON.stringify(spectators),
          clearJudge,
        ],
      );
      await db.query(
        "DELETE FROM room_peers WHERE room_id=$1 AND uid=$2",
        [id, targetUid],
      );
      return reply({ ok: true });
    }

    if (cmd === "judgeMark") {
      const mark = str(d?.mark, 70);
      check(
        ["Strong rebuttal", "Clear mechanism", "Impact weighed"].includes(mark),
        "Invalid highlight.",
      );
      check(state.phase === "Speaking", "Highlights are added during a live speech.");
      const turns = order(r.format, Number(state.c?.seconds || 120));
      const turn = turns[state.i];
      if (turn && state.highlights.length < 40) {
        state.points[turn.side] = Number(state.points[turn.side] || 0) + 1;
        state.reaction = mark;
        state.highlights.push({
          at: state.started ? Math.max(0, Math.floor((now - state.started) / 1000)) : 0,
          label: mark,
        });
        await db.query(
          "UPDATE rooms SET live_state=$2::jsonb,updated=now() WHERE id=$1",
          [id, JSON.stringify(state)],
        );
      }
      return reply({ ok: true });
    }

    check(false, "Unknown room control command.");
  }

  if (task === "roomPulse") {
    const id = d?.id;
    const peerId = str(d?.peerId, 64);
    check(uuid(id), "Invalid room.");
    check(/^[a-zA-Z0-9_-]{8,64}$/.test(peerId), "Invalid peer id.");

    const r = (
      await db.query(
        `SELECT r.*, m.display AS host_name
         FROM rooms r LEFT JOIN members m ON m.uid=r.owner WHERE r.id=$1`,
        [id],
      )
    ).rows[0];
    if (!r) {
      await db.query("DELETE FROM room_peers WHERE peer_id=$1", [peerId]);
      return reply({ closed: true });
    }

    const kicked = parseUidList(r.kicked);
    if (kicked.includes(me.uid)) {
      await db.query("DELETE FROM room_peers WHERE peer_id=$1", [peerId]);
      return reply({ kicked: true });
    }

    const roster = parseRoster(r.roster, r.format);
    const state = ensureLiveState(r, roster);
    if (advanceExpiredTimers(state, r.format, now)) {
      await db.query(
        "UPDATE rooms SET live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
    }

    const spectators = parseUidList(r.spectator_uids);
    const forcedSpectator = spectators.includes(me.uid) && !isAdminRole(me.role);
    const isJudge = r.judge_uid === me.uid;
    const isSpeaker = Object.values(roster).some((v) => v.uid === me.uid);
    const isAdmin = isAdminRole(me.role);
    const watchMode = !!d?.watch || forcedSpectator;

    const myRole: "judge" | "speaker" | "admin" | "audience" | "lobby" =
      isJudge
        ? "judge"
        : isSpeaker && !forcedSpectator
          ? "speaker"
          : isAdmin && !d?.watch
            ? "admin"
            : watchMode
              ? "audience"
              : "lobby";

    const canSendMedia = myRole !== "audience";
    const micLockedForMe = Boolean(r.mute_locked) && !canControlRoom(r, me);
    const effectiveMic = canSendMedia && !micLockedForMe && !!d?.mic;
    const effectiveCam = canSendMedia && !!d?.cam;

    // Prune stale peers (> 15s) and upsert this peer
    await db.query("DELETE FROM room_peers WHERE room_id=$1 AND seen<$2", [
      id,
      now - 15000,
    ]);
    await db.query(
      `INSERT INTO room_peers(peer_id,room_id,uid,display,club_role,room_role,mic,cam,seen)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT(peer_id) DO UPDATE SET
         room_id=$2,uid=$3,display=$4,club_role=$5,room_role=$6,mic=$7,cam=$8,seen=$9`,
      [
        peerId,
        id,
        me.uid,
        me.display,
        me.role,
        myRole,
        effectiveMic,
        effectiveCam,
        now,
      ],
    );

    // Process outgoing WebRTC signals (offers / answers)
    await db.query("DELETE FROM room_signals WHERE created<$1", [now - 60000]);
    if (Array.isArray(d?.signals) && d.signals.length > 0) {
      const activePeers = new Set(
        (
          await db.query("SELECT peer_id FROM room_peers WHERE room_id=$1", [id])
        ).rows.map((row: any) => String(row.peer_id)),
      );
      for (const sig of d.signals.slice(0, 12)) {
        const to = str(sig?.to, 64);
        const kind = sig?.kind === "offer" || sig?.kind === "answer" ? sig.kind : "";
        const sdp = typeof sig?.sdp === "string" ? sig.sdp : "";
        if (!to || !kind || !sdp || sdp.length > 48000 || !activePeers.has(to)) continue;
        // Replace any older unconsumed signal of same kind between same pair
        await db.query(
          "DELETE FROM room_signals WHERE room_id=$1 AND from_peer=$2 AND to_peer=$3 AND kind=$4",
          [id, peerId, to, kind],
        );
        await db.query(
          "INSERT INTO room_signals(room_id,from_peer,to_peer,kind,sdp,created) VALUES($1,$2,$3,$4,$5,$6)",
          [id, peerId, to, kind, sdp, now],
        );
      }
    }

    // Pop incoming signals addressed to this peer
    const incomingSignals = (
      await db.query(
        `DELETE FROM room_signals WHERE to_peer=$1 AND room_id=$2
         RETURNING id,from_peer,kind,sdp`,
        [peerId, id],
      )
    ).rows;

    // Fetch all live peers in this room
    const peers = (
      await db.query(
        `SELECT peer_id,uid,display,club_role,room_role,mic,cam
         FROM room_peers WHERE room_id=$1 AND seen>=$2 ORDER BY seen ASC`,
        [id, now - 15000],
      )
    ).rows;

    // Keep room updated while active peers are present
    await db.query("UPDATE rooms SET updated=now() WHERE id=$1", [id]);

    return reply({
      room: {
        id: r.id,
        owner: r.owner,
        host_name: r.host_name || "IUBDC",
        motion: r.motion,
        format: r.format,
        host_side: r.host_side,
        stage: r.stage,
        judge_uid: r.judge_uid || null,
        judge_name: r.judge_name || "",
        mute_seq: Number(r.mute_seq || 0),
        mute_locked: Boolean(r.mute_locked),
        my_mute_seq: Number(state.peerMuteSeq?.[me.uid] || 0),
        spectator_uids: spectators,
        host_participates: r.host_participates !== false,
        round_id: r.round_id || null,
        roster,
        slots: buildSlots(r.format, roster),
        live_state: state,
      },
      myRole,
      forcedSpectator,
      canControl: canControlRoom(r, me),
      canClose: canCloseRoom(r, me),
      peers,
      signals: incomingSignals,
      serverNow: now,
    });
  }

  if (task === "roomLeavePeer") {
    const peerId = str(d?.peerId, 64);
    if (peerId) {
      await db.query(
        "DELETE FROM room_peers WHERE peer_id=$1 AND uid=$2",
        [peerId, me.uid],
      );
      await db.query(
        "DELETE FROM room_signals WHERE from_peer=$1 OR to_peer=$1",
        [peerId],
      );
    }
    return reply({ ok: true });
  }

  check(false, "Unknown room action.");
}
