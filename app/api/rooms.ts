import {
  type DB,
  Problem,
  reply,
  requireThat as check,
  user,
} from "./db";
import {
  order,
  slotTeamIndex,
  slotTeamKey,
  speakerSlots,
  teamInfoByKey,
  teamInfoFor,
  teamList,
} from "../debate";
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

function addUid(list: string[], uid: string): string[] {
  return list.includes(uid) ? list : [...list, uid];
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
      team: slot.team,
      teamKey: slot.teamKey,
      teamCode: slot.teamCode,
      teamName: slot.teamName,
      takenByUid: entry?.uid || null,
      takenByName: entry?.name || "",
    };
  });
}

function buildParticipantsMap(format: number, roster: Roster) {
  const turns = order(format, 120);
  const out: Record<
    string,
    { side: number; team: string; roles: string[]; name: string }
  > = {};
  for (const [slotKey, entry] of Object.entries(roster)) {
    const idx = Number(slotKey);
    const turn = turns[idx];
    if (!turn || !entry?.uid) continue;
    if (!out[entry.uid]) {
      out[entry.uid] = {
        side: turn.side,
        team: turn.team,
        roles: [turn.role],
        name: entry.name,
      };
    } else if (!out[entry.uid].roles.includes(turn.role)) {
      out[entry.uid].roles.push(turn.role);
    }
  }
  return out;
}

function isAdminRole(role?: string) {
  return role === "admin" || role === "super";
}

function canControlRoom(
  room: { owner: string; judge_uid: string | null },
  me: { uid: string; role: string },
) {
  // ONLY the seated Judge or an Admin / Super Admin Moderator has room & moderator controls.
  // A regular debater (even the room creator) NEVER gets moderator/clock controls.
  if (isAdminRole(me.role)) return true;
  return room.judge_uid === me.uid;
}

function canCloseRoom(
  room: { owner?: string | null; judge_uid: string | null },
  me: { uid: string; role: string },
) {
  return (
    isAdminRole(me.role) ||
    room.judge_uid === me.uid ||
    room.owner === me.uid
  );
}

function isFloorSpeaker(
  uid: string,
  format: number,
  seconds: number,
  turnIndex: number,
  roster: Roster,
  replySpeakers?: { gov?: number; opp?: number },
): boolean {
  const turns = order(format, seconds);
  const turn = turns[turnIndex];
  if (!turn) return false;
  if (turn.role.includes("reply")) {
    // AP Reply must be delivered by the assigned 1st or 2nd speaker (never Whip!)
    const assignedSlot =
      turn.side === 0
        ? replySpeakers?.gov === 2
          ? 2
          : 0
        : replySpeakers?.opp === 3
          ? 3
          : 1;
    const assigned = roster[String(assignedSlot)];
    if (assigned) return assigned.uid === uid;
    // Fallback if assigned slot is empty: allow 1st or 2nd speaker (slots 0/2 for Gov, 1/3 for Opp)
    const fallbackSlots = turn.side === 0 ? ["0", "2"] : ["1", "3"];
    return fallbackSlots.some((k) => roster[k]?.uid === uid);
  }
  const exact = roster[String(turnIndex)];
  if (exact) return exact.uid === uid;
  // If the current slot wasn't claimed by a specific speaker, allow a seated speaker on that exact team
  const turnTeam = slotTeamIndex(format, turnIndex);
  return Object.entries(roster).some(
    ([k, v]) => slotTeamIndex(format, Number(k)) === turnTeam && v.uid === uid,
  );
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
  base.phase =
    base.phase ||
    (r.stage === "Complete"
      ? "Complete"
      : r.stage === "Live"
        ? "Ready"
        : "Lobby");
  base.i = Number.isInteger(base.i) ? base.i : 0;
  base.end = Number(base.end || 0);
  base.started = Number(base.started || 0);
  base.prepPausedRemaining = Number(base.prepPausedRemaining || 0);
  base.log = Array.isArray(base.log) ? base.log : [];
  base.points =
    Array.isArray(base.points) && base.points.length === 2
      ? base.points
      : [0, 0];
  const expectedTeams = r.format === 2 ? 4 : 2;
  base.teamPoints =
    Array.isArray(base.teamPoints) && base.teamPoints.length === expectedTeams
      ? base.teamPoints.map((n: any) => Number(n || 0))
      : Array(expectedTeams).fill(0);
  base.poi = typeof base.poi === "string" ? base.poi : "";
  base.until = Number(base.until || 0);
  base.poiOffers = Array.isArray(base.poiOffers) ? base.poiOffers : [];
  base.activePoi =
    base.activePoi && typeof base.activePoi === "object" ? base.activePoi : null;
  base.poiStats =
    base.poiStats && typeof base.poiStats === "object"
      ? {
          offered: Number(base.poiStats.offered || 0),
          accepted: Number(base.poiStats.accepted || 0),
          declined: Number(base.poiStats.declined || 0),
        }
      : { offered: 0, accepted: 0, declined: 0 };
  base.replySpeakers = {
    gov: base.replySpeakers?.gov === 2 ? 2 : 0,
    opp: base.replySpeakers?.opp === 3 ? 3 : 1,
  };
  base.veto =
    base.veto && typeof base.veto === "object" ? base.veto : undefined;
  base.reaction = typeof base.reaction === "string" ? base.reaction : "";
  base.highlights = Array.isArray(base.highlights) ? base.highlights : [];
  base.verdict = typeof base.verdict === "string" ? base.verdict : "";
  base.peerMuteSeq =
    base.peerMuteSeq && typeof base.peerMuteSeq === "object"
      ? { ...base.peerMuteSeq }
      : {};
  base.prepNotes =
    base.prepNotes && typeof base.prepNotes === "object"
      ? {
          gov: typeof base.prepNotes.gov === "string" ? base.prepNotes.gov : "",
          opp: typeof base.prepNotes.opp === "string" ? base.prepNotes.opp : "",
          og: typeof base.prepNotes.og === "string" ? base.prepNotes.og : "",
          oo: typeof base.prepNotes.oo === "string" ? base.prepNotes.oo : "",
          cg: typeof base.prepNotes.cg === "string" ? base.prepNotes.cg : "",
          co: typeof base.prepNotes.co === "string" ? base.prepNotes.co : "",
        }
      : { gov: "", opp: "", og: "", oo: "", cg: "", co: "" };
  const rawLocks =
    base.sideLocks && typeof base.sideLocks === "object" ? base.sideLocks : {};
  const sideLocks: Record<string, 0 | 1> = {};
  for (const [uidKey, sideVal] of Object.entries(rawLocks)) {
    if (sideVal === 0 || sideVal === 1) sideLocks[uidKey] = sideVal;
  }
  const rawTeamLocks =
    base.teamLocks && typeof base.teamLocks === "object" ? base.teamLocks : {};
  const maxTeamId = r.format === 2 ? 3 : 1;
  const teamLocks: Record<string, number> = {};
  for (const [uidKey, tVal] of Object.entries(rawTeamLocks)) {
    const num = Number(tVal);
    if (Number.isInteger(num) && num >= 0 && num <= maxTeamId) {
      teamLocks[uidKey] = num;
      sideLocks[uidKey] = (num % 2) as 0 | 1;
    }
  }
  for (const [slotKey, entry] of Object.entries(roster)) {
    if (entry?.uid) {
      const tIdx = slotTeamIndex(r.format, Number(slotKey));
      if (teamLocks[entry.uid] === undefined) teamLocks[entry.uid] = tIdx;
      if (sideLocks[entry.uid] === undefined) {
        sideLocks[entry.uid] = (tIdx % 2) as 0 | 1;
      }
    }
  }
  base.sideLocks = sideLocks;
  base.teamLocks = teamLocks;
  return base;
}

function advanceExpiredTimers(state: any, now: number): boolean {
  let changed = false;
  // Auto-advance Prep when countdown hits 00:00 (unless paused)
  if (
    state.phase === "Prep" &&
    !state.prepPausedRemaining &&
    state.end > 0 &&
    now >= state.end
  ) {
    state.phase = "Ready";
    state.end = 0;
    changed = true;
  }
  // Do NOT auto-stop Speaking at 00:00 — allow Judge to grant overtime and stop when ready.
  if (
    (state.poi === "accepted" || state.activePoi) &&
    state.until > 0 &&
    now >= state.until
  ) {
    state.activePoi = null;
    state.poi =
      Array.isArray(state.poiOffers) && state.poiOffers.length > 0
        ? "offered"
        : "";
    state.until = 0;
    changed = true;
  }
  return changed;
}

async function findOwnedActiveRoom(
  db: DB,
  uid: string,
  excludeRoomId?: string,
): Promise<{ id: string; motion: string } | null> {
  const row = (
    await db.query(
      `SELECT id, motion FROM rooms
       WHERE ((stage='Lobby' AND updated > now() - interval '6 hours')
          OR (stage='Live' AND updated > now() - interval '4 hours'))
         AND owner = $1
         AND ($2::uuid IS NULL OR id <> $2::uuid)
       ORDER BY updated DESC
       LIMIT 1`,
      [uid, excludeRoomId || null],
    )
  ).rows[0];
  return row ? { id: row.id, motion: row.motion } : null;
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
              r.stage,r.roster,r.live_state,r.kicked,r.spectator_uids,r.joined_uids,r.host_participates,r.round_id,r.updated,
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

  const lockedRoom =
    me && !isAdminRole(me.role) ? await findOwnedActiveRoom(db, me.uid) : null;

  return rows.map((r: any) => {
    const roster = parseRoster(r.roster, r.format);
    const liveState = ensureLiveState(r, roster);
    const kicked = parseUidList(r.kicked);
    const joined = parseUidList(r.joined_uids);
    const slots = buildSlots(r.format, roster);
    const govSlots = slots.filter((s) => s.side === 0);
    const oppSlots = slots.filter((s) => s.side === 1);
    const mySlots = me
      ? slots.filter((s) => s.takenByUid === me.uid).map((s) => s.index)
      : [];
    const isJudge = !!(me && r.judge_uid === me.uid);
    const isSeated = !!(
      me &&
      (mySlots.length > 0 || isJudge || joined.includes(me.uid))
    );
    const isKicked = !!(me && kicked.includes(me.uid));
    const blockedByOtherRoom = !!(lockedRoom && lockedRoom.id !== r.id);
    const myLockedSide: number =
      me && !isAdminRole(me.role) && liveState.sideLocks?.[me.uid] !== undefined
        ? Number(liveState.sideLocks[me.uid])
        : -1;
    const myLockedTeam: number =
      me && !isAdminRole(me.role) && liveState.teamLocks?.[me.uid] !== undefined
        ? Number(liveState.teamLocks[me.uid])
        : -1;
    const canJoinOpenSeat =
      r.stage !== "Complete" &&
      !["Review", "Complete"].includes(String(liveState.phase || "Lobby"));
    const teamsSummary = teamList(r.format).map((ti) => {
      const tSlots = slots.filter((s) => s.team === ti.id);
      const openSlots = tSlots.filter((s) => !s.takenByUid);
      return {
        id: ti.id,
        key: ti.key,
        code: ti.code,
        name: ti.name,
        bench: ti.bench,
        benchName: ti.benchName,
        open_count: openSlots.length,
        open:
          canJoinOpenSeat &&
          !isKicked &&
          !blockedByOtherRoom &&
          (myLockedTeam === -1 || myLockedTeam === ti.id) &&
          openSlots.length > 0,
        slots: tSlots,
      };
    });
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
      phase: liveState.phase || "Lobby",
      round_id: r.round_id,
      updated: r.updated,
      peer_count: Number(r.peer_count || 0),
      slots,
      teams: teamsSummary,
      is_mine: !!(me && r.owner === me.uid),
      is_judge: isJudge,
      is_seated: isSeated,
      is_kicked: isKicked,
      my_slots: mySlots,
      my_locked_side: myLockedSide,
      my_locked_team: myLockedTeam,
      locked_room_id: blockedByOtherRoom ? lockedRoom!.id : null,
      locked_room_motion: blockedByOtherRoom ? lockedRoom!.motion : "",
      can_close: !!(me && canCloseRoom(r, me)),
      gov_open:
        canJoinOpenSeat &&
        !isKicked &&
        !blockedByOtherRoom &&
        myLockedSide !== 1 &&
        (r.format !== 2
          ? govSlots.some((s) => !s.takenByUid)
          : teamsSummary.some((t) => t.bench === 0 && t.open)),
      opp_open:
        canJoinOpenSeat &&
        !isKicked &&
        !blockedByOtherRoom &&
        myLockedSide !== 0 &&
        (r.format !== 2
          ? oppSlots.some((s) => !s.takenByUid)
          : teamsSummary.some((t) => t.bench === 1 && t.open)),
      judge_open:
        !isKicked &&
        !blockedByOtherRoom &&
        !r.judge_uid &&
        mySlots.length === 0,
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
              r.kicked,r.spectator_uids,r.joined_uids,r.host_participates,r.updated,m.display AS host_name
       FROM rooms r LEFT JOIN members m ON m.uid=r.owner WHERE r.id=$1`,
      [id],
    )
  ).rows[0];
  check(r, "Debate room has closed.", 404);
  const kicked = parseUidList(r.kicked);
  check(
    !kicked.includes(me.uid),
    "You were removed from this debate room.",
    403,
  );
  const roster = parseRoster(r.roster, r.format);
  const liveState = ensureLiveState(r, roster);
  delete liveState.prepNotes;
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

    // Only a regular debater who ALREADY CREATED an active room must close it before creating another.
    // Admins and Super Admins can freely create multiple rooms without closing existing ones.
    if (!isAdminRole(me.role)) {
      const locked = await findOwnedActiveRoom(db, me.uid, id);
      check(
        !locked,
        locked
          ? `You already created an active debate room (“${locked.motion}”). Close your room before creating another.`
          : "",
        409,
      );
    }

    // Prevent accidental duplicate rooms (Admins/Super Admins may open parallel rooms for the same motion, guarded only against rapid double-click)
    const duplicate = isAdminRole(me.role)
      ? (
          await db.query(
            `SELECT id FROM rooms
             WHERE lower(trim(motion)) = lower(trim($1))
               AND format = $2
               AND owner = $4
               AND created > now() - interval '8 seconds'
               AND id <> $3
             LIMIT 1`,
            [motion, format, id, me.uid],
          )
        ).rows[0]
      : (
          await db.query(
            `SELECT id, owner, stage FROM rooms
             WHERE lower(trim(motion)) = lower(trim($1))
               AND format = $2
               AND ((stage='Lobby' AND updated > now() - interval '6 hours')
                 OR (stage='Live' AND updated > now() - interval '4 hours'))
               AND id <> $3
             ORDER BY updated DESC
             LIMIT 1`,
            [motion, format, id],
          )
        ).rows[0];
    check(
      !duplicate,
      "An active debate room for this exact motion and format already exists on Debate Sessions. Join the existing room or choose a different motion.",
      409,
    );

    const seconds = Math.max(
      60,
      Math.min(600, Number(d?.seconds || (format === 0 ? 120 : 420))),
    );
    const rawTeam =
      d?.team !== undefined && d?.team !== null && d?.team !== ""
        ? Number(d.team)
        : undefined;
    const maxTeamId = format === 2 ? 3 : 1;
    const hostTeam =
      rawTeam !== undefined &&
      Number.isInteger(rawTeam) &&
      rawTeam >= 0 &&
      rawTeam <= maxTeamId
        ? rawTeam
        : d?.host_side === 1 || d?.side === 1
          ? 1
          : 0;
    const hostSide: 0 | 1 = (hostTeam % 2) as 0 | 1;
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
    const joinedUids: string[] = [];

    if (joinMode === "speaker") {
      const validTeamSlots = speakerSlots(format).filter(
        (s) => s.team === hostTeam,
      );
      const validIndexSet = new Set(validTeamSlots.map((s) => s.index));
      const requestedList: number[] = Array.isArray(d?.slots)
        ? d.slots
            .map((x: unknown) => Number(x))
            .filter((n: number) => validIndexSet.has(n))
        : [];
      if (!requestedList.length) {
        const requestedSlot =
          d?.slot !== undefined && d?.slot !== null && d?.slot !== ""
            ? Number(d.slot)
            : validTeamSlots[0]?.index ?? hostSide;
        const chosenSlot = validIndexSet.has(requestedSlot)
          ? requestedSlot
          : validTeamSlots[0]?.index ?? hostSide;
        requestedList.push(chosenSlot);
        if (
          d?.secondSlot !== undefined &&
          d?.secondSlot !== null &&
          d?.secondSlot !== ""
        ) {
          const second = Number(d.secondSlot);
          if (second !== chosenSlot && validIndexSet.has(second)) {
            requestedList.push(second);
          }
        }
      }
      for (const sIdx of Array.from(new Set(requestedList))) {
        roster[String(sIdx)] = { uid: me.uid, name: displayName };
      }
      if (!isAdminRole(me.role)) joinedUids.push(me.uid);
    } else if (joinMode === "judge") {
      judgeUid = me.uid;
      judgeName = displayName;
      if (!isAdminRole(me.role)) joinedUids.push(me.uid);
    }

    const liveState = {
      phase: "Lobby",
      i: 0,
      end: 0,
      started: 0,
      prep: !!d?.prep,
      prepPausedRemaining: 0,
      c: {
        m: Number(d?.m || 0),
        f: format,
        seconds,
        side: hostSide,
        opponent: "Live opponent",
        judge: "Human judge",
        cloud: false,
        selected:
          d?.selected && typeof d.selected === "object"
            ? d.selected
            : undefined,
        fixture: str(d?.fixture, 64) || undefined,
        names: namesFromRoster(roster),
      },
      log: [],
      verdict: "",
      ballot: undefined,
      poi: "",
      until: 0,
      poiOffers: [],
      activePoi: null,
      poiStats: { offered: 0, accepted: 0, declined: 0 },
      points: [0, 0],
      teamPoints: format === 2 ? [0, 0, 0, 0] : [0, 0],
      replySpeakers: { gov: 0, opp: 1 },
      veto:
        format === 1 &&
        Array.isArray(d?.vetoMotions) &&
        d.vetoMotions.length === 3
          ? {
              active: true,
              motions: d.vetoMotions.slice(0, 3).map((vm: any) => ({
                title: str(vm?.title, 260) || "Club motion",
                info: str(vm?.info, 800) || "",
                event: str(vm?.event, 80) || "IUBDC Veto Draw",
                topic: str(vm?.topic, 48) || "Parliamentary",
              })),
              govVeto: null,
              oppVeto: null,
              chosenIndex: null,
            }
          : undefined,
      reaction: "",
      highlights: [],
      roster,
      sideLocks:
        joinMode === "speaker" && !isAdminRole(me.role)
          ? { [me.uid]: hostSide }
          : {},
      teamLocks:
        joinMode === "speaker" && !isAdminRole(me.role)
          ? { [me.uid]: hostTeam }
          : {},
      peerMuteSeq: {},
      prepNotes: { gov: "", opp: "", og: "", oo: "", cg: "", co: "" },
    };

    await db.query(
      `INSERT INTO rooms(
        id,owner,motion,format,host_side,opponent_mode,judge_mode,
        gov_name,opp_name,judge_name,gov_uid,opp_uid,judge_uid,
        stage,roster,live_state,joined_uids,host_participates
      ) VALUES($1,$2,$3,$4,$5,'Live opponent','Human judge',$6,$7,$8,$9,$10,$11,'Lobby',$12::jsonb,$13::jsonb,$14::jsonb,$15)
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
        JSON.stringify(joinedUids),
        joinMode !== "observer",
      ],
    );
    return reply({ ok: true, id, roomUrl: "/room?room=" + id });
  }

  if (task === "roomClose") {
    const id = d?.id;
    check(uuid(id), "Invalid room.");
    const r = (
      await db.query(
        "SELECT id,owner,judge_uid FROM rooms WHERE id=$1 FOR UPDATE",
        [id],
      )
    ).rows[0];
    if (!r) return reply({ ok: true });
    check(
      canCloseRoom(r, me),
      "Only the room creator, Judge, Admin, or Super Admin can close this room.",
      403,
    );
    await db.query("DELETE FROM rooms WHERE id=$1", [id]);
    return reply({ ok: true });
  }

  if (task === "roomJoin") {
    const id = d?.id;
    const rawRole = str(d?.role, 16);
    const role = [
      "gov",
      "opp",
      "og",
      "oo",
      "cg",
      "co",
      "judge",
      "admin",
      "audience",
    ].includes(rawRole)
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
    let joinedUids = parseUidList(r.joined_uids);

    if (role === "audience") {
      return reply({ roomUrl: `/room?room=${id}&watch=1` });
    }

    // Only a regular debater who CREATED an open room must close it before joining a different room.
    // Other debaters, Admins, and Super Admins can freely join any room without closing another room.
    if (!isAdminRole(me.role)) {
      const locked = await findOwnedActiveRoom(db, me.uid, id);
      check(
        !locked,
        locked
          ? `You created an active debate room (“${locked.motion}”). Close your room first before joining another session.`
          : "",
        409,
      );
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
      const holdsSeat = Object.values(roster).some((e) => e.uid === me.uid);
      check(
        !holdsSeat,
        "Release your speaker seat and leave the room first before joining as Judge.",
        409,
      );
      delete state.sideLocks[me.uid];
      delete state.teamLocks[me.uid];
      state.c.names = namesFromRoster(roster);
      state.roster = roster;
      const nextSpectators = spectators.filter((u) => u !== me.uid);
      if (!isAdminRole(me.role)) joinedUids = addUid(joinedUids, me.uid);
      await db.query(
        `UPDATE rooms SET judge_uid=$2,judge_name=$3,judge_mode='Human judge',
          roster=$4::jsonb,live_state=$5::jsonb,gov_name=$6,opp_name=$7,
          spectator_uids=$8::jsonb,joined_uids=$9::jsonb,updated=now() WHERE id=$1`,
        [
          id,
          me.uid,
          me.display,
          JSON.stringify(roster),
          JSON.stringify(state),
          sideSummary(roster, 0),
          sideSummary(roster, 1),
          JSON.stringify(nextSpectators),
          JSON.stringify(joinedUids),
        ],
      );
      return reply({ roomUrl: `/room?room=${id}`, role: "judge" });
    }

    // Joining as Government/Opposition or BP (OG/OO/CG/CO) speaker
    // Allow joining open seats during Lobby, Prep, Ready, or Live Speaking (before Review/Complete)
    check(
      r.stage !== "Complete" &&
        !["Review", "Complete"].includes(String(state.phase || "Lobby")),
      "This debate has already finished. Spectate or review in History instead.",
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

    const allFormatSlots = speakerSlots(r.format);
    const explicitSlot =
      d?.slot !== undefined && d?.slot !== null && d?.slot !== ""
        ? Number(d.slot)
        : undefined;
    let targetTeam: number;
    if (r.format === 2) {
      const byKey = teamInfoByKey(2, role);
      if (byKey) {
        targetTeam = byKey.id;
      } else if (
        explicitSlot !== undefined &&
        allFormatSlots.some((s) => s.index === explicitSlot)
      ) {
        targetTeam = slotTeamIndex(2, explicitSlot);
      } else {
        const bench: 0 | 1 = role === "opp" ? 1 : 0;
        const firstBenchOpen = allFormatSlots.find(
          (s) => s.side === bench && !roster[String(s.index)],
        );
        targetTeam = firstBenchOpen ? firstBenchOpen.team : bench;
      }
    } else {
      targetTeam = role === "opp" || role === "oo" || role === "co" ? 1 : 0;
    }
    const side: 0 | 1 = (targetTeam % 2) as 0 | 1;
    const lockedTeam = state.teamLocks?.[me.uid];
    const lockedTeamName =
      lockedTeam !== undefined
        ? teamInfoFor(r.format, lockedTeam)?.name ||
          (lockedTeam % 2 === 0 ? "Government" : "Opposition")
        : "";
    check(
      isAdminRole(me.role) ||
        lockedTeam === undefined ||
        lockedTeam === targetTeam,
      `You joined ${lockedTeamName} and cannot switch teams. You can change roles inside your own team, or ask the Judge to swap you.`,
      409,
    );
    const teamSlots = allFormatSlots.filter((s) => s.team === targetTeam);
    let chosenSlot: number;
    if (explicitSlot !== undefined) {
      chosenSlot = explicitSlot;
      check(
        teamSlots.some((s) => s.index === chosenSlot),
        "Selected speaker role does not belong to that team.",
      );
    } else {
      const firstOpen = teamSlots.find((s) => !roster[String(s.index)]);
      check(
        firstOpen,
        "All speaker spots on that team are already taken.",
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

    if (isAdminRole(me.role)) {
      for (const [k, entry] of Object.entries(roster)) {
        if (
          entry.uid === me.uid &&
          slotTeamIndex(r.format, Number(k)) !== targetTeam
        ) {
          delete roster[k];
        }
      }
    }

    roster[slotKey] = { uid: me.uid, name: me.display };
    if (!isAdminRole(me.role)) {
      state.teamLocks[me.uid] = targetTeam;
      state.sideLocks[me.uid] = side;
      joinedUids = addUid(joinedUids, me.uid);
    }
    state.c.names = namesFromRoster(roster);
    state.roster = roster;

    await db.query(
      `UPDATE rooms SET gov_name=$2,opp_name=$3,roster=$4::jsonb,live_state=$5::jsonb,joined_uids=$6::jsonb,updated=now()
       WHERE id=$1`,
      [
        id,
        sideSummary(roster, 0),
        sideSummary(roster, 1),
        JSON.stringify(roster),
        JSON.stringify(state),
        JSON.stringify(joinedUids),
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
    const slotInfo = speakerSlots(r.format).find((s) => s.index === slot);
    check(slotInfo, "Invalid speaker position.");

    const roster = parseRoster(r.roster, r.format);
    const state = ensureLiveState(r, roster);
    let joinedUids = parseUidList(r.joined_uids);
    const slotKey = String(slot);
    const occupant = roster[slotKey];
    const ctrl = canControlRoom(r, me);
    check(
      ctrl ||
        r.stage === "Lobby" ||
        ["Lobby", "Prep", "Ready"].includes(String(state.phase || "Lobby")),
      "Speaker seats can only be changed in Lobby, Prep, or before speeches begin.",
    );

    if (!label || act === "leave") {
      check(
        !occupant || occupant.uid === me.uid || ctrl,
        "You can only leave your own speaker seat.",
        403,
      );
      const removedUid = occupant?.uid;
      delete roster[slotKey];
      // If Judge/Admin cleared another debater's last seat, clear their side lock too
      if (
        removedUid &&
        removedUid !== me.uid &&
        ctrl &&
        !Object.values(roster).some((v) => v.uid === removedUid)
      ) {
        delete state.sideLocks[removedUid];
        delete state.teamLocks[removedUid];
      }
    } else {
      if (!isAdminRole(me.role)) {
        const locked = await findOwnedActiveRoom(db, me.uid, id);
        check(
          !locked,
          locked
            ? `You created an active debate room (“${locked.motion}”). Close your room first before joining another session.`
            : "",
          409,
        );
      }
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
      const myLockedTeam = state.teamLocks?.[me.uid];
      const lockedLabel =
        myLockedTeam !== undefined
          ? teamInfoFor(r.format, myLockedTeam)?.name ||
            (myLockedTeam % 2 === 0 ? "Government" : "Opposition")
          : "";
      check(
        ctrl || myLockedTeam === undefined || myLockedTeam === slotInfo.team,
        `You joined ${lockedLabel} and cannot switch to another competing team. You can swap roles within ${lockedLabel}, or ask the Judge to swap you.`,
        409,
      );
      const myEntries = Object.entries(roster).filter(
        ([k, v]) => v.uid === me.uid && k !== slotKey,
      );
      const otherTeam = myEntries.some(
        ([k]) => slotTeamIndex(r.format, Number(k)) !== slotInfo.team,
      );
      check(
        !otherTeam,
        "You cannot hold seats on two different competing teams.",
        409,
      );
      if (act === "move") {
        // Atomically swap to a different role inside the user's own team
        for (const [k, v] of Object.entries(roster)) {
          if (
            v.uid === me.uid &&
            slotTeamIndex(r.format, Number(k)) === slotInfo.team
          ) {
            delete roster[k];
          }
        }
      }
      roster[slotKey] = { uid: me.uid, name: label };
      if (!isAdminRole(me.role)) {
        state.teamLocks[me.uid] = slotInfo.team;
        state.sideLocks[me.uid] = slotInfo.side as 0 | 1;
        joinedUids = addUid(joinedUids, me.uid);
      }
    }

    state.c.names = namesFromRoster(roster);
    state.roster = roster;
    await db.query(
      "UPDATE rooms SET gov_name=$2,opp_name=$3,roster=$4::jsonb,live_state=$5::jsonb,joined_uids=$6::jsonb,updated=now() WHERE id=$1",
      [
        id,
        sideSummary(roster, 0),
        sideSummary(roster, 1),
        JSON.stringify(roster),
        JSON.stringify(state),
        JSON.stringify(joinedUids),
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
    advanceExpiredTimers(state, now);
    let spectators = parseUidList(r.spectator_uids);
    let joinedUids = parseUidList(r.joined_uids);
    const isAdmin = isAdminRole(me.role);
    const isJudge = r.judge_uid === me.uid;
    const ctrl = canControlRoom(r, me);

    if (cmd === "savePrepNote") {
      check(state.phase === "Prep", "Prep notes are editable during prep time.");
      const myEntry = Object.entries(roster).find(([, v]) => v.uid === me.uid);
      check(myEntry, "Only seated debaters can edit private team prep notes.", 403);
      const myTeamKey = slotTeamKey(r.format, Number(myEntry[0]));
      const note = typeof d?.note === "string" ? d.note.slice(0, 4000) : "";
      state.prepNotes[myTeamKey] = note;
      await db.query(
        "UPDATE rooms SET live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
      return reply({ ok: true });
    }

    if (cmd === "claimJudge") {
      if (!isAdmin) {
        const locked = await findOwnedActiveRoom(db, me.uid, id);
        check(
          !locked,
          locked
            ? `You created an active debate room (“${locked.motion}”). Close your room first before joining another session.`
            : "",
          409,
        );
        const holdsSeat = Object.values(roster).some((e) => e.uid === me.uid);
        const hasTeamLock =
          state.teamLocks?.[me.uid] !== undefined ||
          state.sideLocks?.[me.uid] !== undefined;
        check(
          !holdsSeat && !hasTeamLock,
          "You cannot join as Judge while seated as a debater. Release your speaker seat and leave the room first, then join as Judge from Sessions.",
          403,
        );
      }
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
      delete state.sideLocks[me.uid];
      delete state.teamLocks[me.uid];
      spectators = spectators.filter((u) => u !== me.uid);
      if (!isAdmin) joinedUids = addUid(joinedUids, me.uid);
      state.c.names = namesFromRoster(roster);
      state.roster = roster;
      await db.query(
        `UPDATE rooms SET judge_uid=$2,judge_name=$3,roster=$4::jsonb,live_state=$5::jsonb,
          gov_name=$6,opp_name=$7,spectator_uids=$8::jsonb,joined_uids=$9::jsonb,updated=now() WHERE id=$1`,
        [
          id,
          me.uid,
          me.display,
          JSON.stringify(roster),
          JSON.stringify(state),
          sideSummary(roster, 0),
          sideSummary(roster, 1),
          JSON.stringify(spectators),
          JSON.stringify(joinedUids),
        ],
      );
      return reply({ ok: true });
    }

    if (cmd === "leaveJudge") {
      check(
        isJudge || isAdmin,
        "Only the judge or an admin can vacate the judge seat.",
        403,
      );
      await db.query(
        "UPDATE rooms SET judge_uid=NULL,judge_name='',updated=now() WHERE id=$1",
        [id],
      );
      return reply({ ok: true });
    }

    if (cmd === "setReplySpeaker") {
      check(
        r.format === 1,
        "Reply speakers apply to Asian Parliamentary rounds only.",
      );
      const side = Number(d?.side);
      const slot = Number(d?.slot);
      check(side === 0 || side === 1, "Invalid side.");
      if (side === 0) {
        check(
          slot === 0 || slot === 2,
          "In AP, Government Reply must be delivered by Prime Minister (1st) or Deputy Prime Minister (2nd) — Government Whip cannot give the reply speech.",
        );
      } else {
        check(
          slot === 1 || slot === 3,
          "In AP, Opposition Reply must be delivered by Leader of Opposition (1st) or Deputy Leader of Opposition (2nd) — Opposition Whip cannot give the reply speech.",
        );
      }
      const mySideEntry = Object.entries(roster).find(([, v]) => v.uid === me.uid);
      const mySide = mySideEntry ? Number(mySideEntry[0]) % 2 : -1;
      check(
        ctrl || mySide === side,
        "Only a seated speaker on that team or the Judge can choose the reply speaker.",
        403,
      );
      if (side === 0) state.replySpeakers.gov = slot as 0 | 2;
      else state.replySpeakers.opp = slot as 1 | 3;
      await db.query(
        "UPDATE rooms SET live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
      return reply({ ok: true, replySpeakers: state.replySpeakers });
    }

    if (cmd === "vetoMotion") {
      check(state.phase === "Lobby", "Motion veto is only available in Lobby.");
      check(
        state.veto && state.veto.active && Array.isArray(state.veto.motions),
        "No active 3-motion veto draw in this room.",
      );
      const idx = Number(d?.index);
      check([0, 1, 2].includes(idx), "Choose one of the 3 motions to veto.");
      const mySideEntry = Object.entries(roster).find(([, v]) => v.uid === me.uid);
      const mySide = mySideEntry ? Number(mySideEntry[0]) % 2 : -1;
      const targetSide =
        ctrl && (d?.side === 0 || d?.side === 1) ? Number(d.side) : mySide;
      check(
        targetSide === 0 || targetSide === 1,
        "Only seated Government or Opposition debaters (or the Judge) can cast a veto.",
        403,
      );
      if (targetSide === 0) {
        check(
          state.veto.oppVeto !== idx,
          "Opposition already vetoed that motion — choose another.",
          409,
        );
        state.veto.govVeto = idx;
      } else {
        check(
          state.veto.govVeto !== idx,
          "Government already vetoed that motion — choose another.",
          409,
        );
        state.veto.oppVeto = idx;
      }
      let nextMotion = r.motion;
      if (state.veto.govVeto !== null && state.veto.oppVeto !== null) {
        const remainingIdx = [0, 1, 2].find(
          (n) => n !== state.veto.govVeto && n !== state.veto.oppVeto,
        );
        if (remainingIdx !== undefined) {
          state.veto.chosenIndex = remainingIdx;
          state.veto.active = false;
          const win = state.veto.motions[remainingIdx];
          if (win?.title) {
            nextMotion = win.title;
            state.c.selected = {
              id: "veto-" + remainingIdx,
              title: win.title,
              event: win.event || "AP Veto Draw",
              topic: win.topic || "Parliamentary",
              round: "Veto Draw",
              info: win.info || "",
              url: "",
              year: String(new Date().getFullYear()),
              style: "AP",
              tags: [],
            };
          }
        }
      }
      await db.query(
        "UPDATE rooms SET motion=$2,live_state=$3::jsonb,updated=now() WHERE id=$1",
        [id, nextMotion, JSON.stringify(state)],
      );
      return reply({ ok: true, veto: state.veto, motion: nextMotion });
    }

    if (cmd === "poi") {
      check(
        state.phase === "Speaking",
        "Points of information are only available during a speech.",
      );
      const turns = order(r.format, Number(state.c?.seconds || 120));
      const turn = turns[state.i];
      check(turn && turn.poi, "POIs are not permitted during this speech.");
      const poiAction = str(d?.poiAction, 16);
      const remaining = Math.max(0, Math.ceil((state.end - now) / 1000));
      const elapsed = state.started
        ? Math.max(0, Math.floor((now - state.started) / 1000))
        : Math.max(0, turn.duration - remaining);
      if (!["withdraw", "decline", "declineAll", "endPoi"].includes(poiAction)) {
        check(
          elapsed >= 60 && remaining > 60,
          "Protected time — POIs are closed during the first and final minute.",
        );
      }
      const mySideEntry = Object.entries(roster).find(
        ([, v]) => v.uid === me.uid,
      );
      const mySlotIdx = mySideEntry ? Number(mySideEntry[0]) : -1;
      const mySide = mySlotIdx >= 0 ? mySlotIdx % 2 : -1;
      const myTeam = mySlotIdx >= 0 ? slotTeamIndex(r.format, mySlotIdx) : -1;
      const myTeamInfo = myTeam >= 0 ? teamInfoFor(r.format, myTeam) : undefined;
      const isCurrentFloor = isFloorSpeaker(
        me.uid,
        r.format,
        Number(state.c?.seconds || 120),
        state.i,
        roster,
        state.replySpeakers,
      );

      if (poiAction === "offer") {
        check(mySide !== -1, "Only seated debaters can offer a POI.");
        check(
          mySide !== turn.side,
          r.format === 2
            ? "In BP, teams on the same bench cannot offer POIs to one another — only opposite-bench teams may offer."
            : "Only the opposing bench can offer a POI.",
          403,
        );
        check(
          !state.activePoi,
          "A POI is already in progress. Wait until it finishes.",
          409,
        );
        if (!state.poiOffers.some((o: any) => o.uid === me.uid)) {
          state.poiOffers.push({
            uid: me.uid,
            name: mySideEntry?.[1]?.name || me.display,
            team: myTeam,
            teamCode: myTeamInfo?.code || (mySide ? "OPP" : "GOV"),
            teamName: myTeamInfo?.name || (mySide ? "Opposition" : "Government"),
            at: now,
          });
          state.poiStats.offered += 1;
        }
        state.poi = "offered";
      } else if (poiAction === "withdraw") {
        state.poiOffers = state.poiOffers.filter((o: any) => o.uid !== me.uid);
        if (!state.activePoi) {
          state.poi = state.poiOffers.length > 0 ? "offered" : "";
        }
      } else if (poiAction === "accept") {
        check(
          ctrl || isCurrentFloor,
          "Only the active floor speaker or Judge can accept a POI.",
          403,
        );
        const targetUid = str(d?.targetUid, 64);
        const target =
          (targetUid
            ? state.poiOffers.find((o: any) => o.uid === targetUid)
            : state.poiOffers[0]) || null;
        check(target, "No pending POI offer to accept.");
        state.activePoi = {
          uid: target.uid,
          name: target.name,
          team: target.team,
          teamCode: target.teamCode,
          teamName: target.teamName,
          startedAt: now,
          until: now + 15000,
        };
        state.poiOffers = [];
        state.poi = "accepted";
        state.until = now + 15000;
        state.poiStats.accepted += 1;
      } else if (poiAction === "decline") {
        check(
          ctrl || isCurrentFloor,
          "Only the active floor speaker or Judge can decline a POI.",
          403,
        );
        const targetUid = str(d?.targetUid, 64);
        const before = state.poiOffers.length;
        state.poiOffers = targetUid
          ? state.poiOffers.filter((o: any) => o.uid !== targetUid)
          : state.poiOffers.slice(1);
        if (state.poiOffers.length < before) {
          state.poiStats.declined += 1;
        }
        if (!state.activePoi) {
          state.poi = state.poiOffers.length > 0 ? "offered" : "";
        }
      } else if (poiAction === "declineAll") {
        check(
          ctrl || isCurrentFloor,
          "Only the active floor speaker or Judge can decline POIs.",
          403,
        );
        state.poiStats.declined += state.poiOffers.length;
        state.poiOffers = [];
        if (!state.activePoi) state.poi = "";
      } else if (poiAction === "endPoi") {
        check(
          ctrl || isCurrentFloor || state.activePoi?.uid === me.uid,
          "Only the floor speaker, POI speaker, or Judge can end this POI.",
          403,
        );
        state.activePoi = null;
        state.until = 0;
        state.poi = state.poiOffers.length > 0 ? "offered" : "";
      }
      await db.query(
        "UPDATE rooms SET live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
      return reply({ ok: true });
    }

    if (cmd === "endSpeech") {
      const isCurrentFloor = isFloorSpeaker(
        me.uid,
        r.format,
        Number(state.c?.seconds || 120),
        state.i,
        roster,
        state.replySpeakers,
      );
      check(
        ctrl || isCurrentFloor,
        "Only the Judge, Admin, or current speaker can stop this speech.",
        403,
      );
      check(state.phase === "Speaking", "No speech is currently active.");
      const turns = order(r.format, Number(state.c?.seconds || 120));
      const turn = turns[state.i];
      const elapsed = state.started
        ? Math.max(1, Math.ceil((now - state.started) / 1000))
        : 1;
      const replySlotIdx =
        turn.side === 0
          ? state.replySpeakers?.gov === 2
            ? 2
            : 0
          : state.replySpeakers?.opp === 3
            ? 3
            : 1;
      const speakerName = turn.role.includes("reply")
        ? roster[String(replySlotIdx)]?.name ||
          state.c?.names?.[String(replySlotIdx)] ||
          state.c?.names?.[String(turn.side)] ||
          ""
        : state.c?.names?.[String(state.i)] || "";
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
          pois: {
            offered: Number(state.poiStats?.offered || 0),
            accepted: Number(state.poiStats?.accepted || 0),
            declined: Number(state.poiStats?.declined || 0),
          },
        },
      ];
      state.poi = "";
      state.until = 0;
      state.poiOffers = [];
      state.activePoi = null;
      state.poiStats = { offered: 0, accepted: 0, declined: 0 };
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

    // All remaining control commands strictly require the seated Judge or an Admin / Super Admin Moderator
    check(
      ctrl,
      "Only the Judge or an Admin Moderator can control this room.",
      403,
    );

    if (cmd === "startDebate") {
      check(state.phase === "Lobby", "Debate has already started.");
      const turns = order(r.format, Number(state.c?.seconds || 120));
      const usePrep = !!d?.prep && r.format > 0;
      const openFloorFirst = !!d?.openFloorFirst && !usePrep;
      let roundId = r.round_id as string | null;
      if (!roundId) {
        roundId = crypto.randomUUID();
        const speakers = turns.map((t, idx) => {
          if (t.role.includes("reply")) {
            const rSlot =
              t.side === 0
                ? state.replySpeakers?.gov === 2
                  ? 2
                  : 0
                : state.replySpeakers?.opp === 3
                  ? 3
                  : 1;
            return roster[String(rSlot)]?.name || state.c?.names?.[String(rSlot)] || t.team;
          }
          return state.c?.names?.[String(idx)] || t.team;
        });
        const participants = buildParticipantsMap(r.format, roster);
        await db.query(
          `INSERT INTO rounds(id,owner,motion,format,judge,judge_uid,speakers,participants,state)
           VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,'Live')`,
          [
            roundId,
            r.owner,
            r.motion,
            r.format,
            r.judge_name || "Human judge",
            r.judge_uid || null,
            JSON.stringify(speakers),
            JSON.stringify(participants),
          ],
        );
      }
      state.id = roundId;
      state.i = 0;
      state.log = [];
      state.points = [0, 0];
      state.teamPoints = r.format === 2 ? [0, 0, 0, 0] : [0, 0];
      state.reaction = "";
      state.verdict = "";
      state.ballot = undefined;
      state.poi = "";
      state.until = 0;
      state.poiOffers = [];
      state.activePoi = null;
      state.poiStats = { offered: 0, accepted: 0, declined: 0 };
      state.highlights = [];
      state.prepPausedRemaining = 0;
      if (usePrep) {
        state.phase = "Prep";
        state.started = now;
        state.end = now + (r.format === 1 ? 1800 : 900) * 1000;
      } else if (openFloorFirst) {
        // Judge speaks beforehand and clicks Begin speech when ready
        state.phase = "Ready";
        state.started = 0;
        state.end = 0;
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
      state.prepPausedRemaining = 0;
      state.poi = "";
      state.until = 0;
      state.poiOffers = [];
      state.activePoi = null;
      state.poiStats = { offered: 0, accepted: 0, declined: 0 };
      state.highlights = [];
      await db.query(
        "UPDATE rooms SET stage='Live',live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
      return reply({ ok: true });
    }

    if (cmd === "skipSpeech") {
      check(state.phase === "Ready", "Can only skip when waiting for a speech.");
      const turns = order(r.format, Number(state.c?.seconds || 120));
      const turn = turns[state.i];
      if (turn) {
        const skipReplySlot =
          turn.side === 0
            ? state.replySpeakers?.gov === 2
              ? 2
              : 0
            : state.replySpeakers?.opp === 3
              ? 3
              : 1;
        const skipSpeaker = turn.role.includes("reply")
          ? roster[String(skipReplySlot)]?.name ||
            state.c?.names?.[String(skipReplySlot)] ||
            turn.team
          : state.c?.names?.[String(state.i)] || turn.team;
        state.log = [
          ...state.log,
          {
            role: turn.role,
            team: turn.team,
            side: turn.side,
            seconds: 0,
            text: "Skipped by Judge",
            speaker: skipSpeaker,
            highlights: [],
          },
        ];
      }
      if (state.i + 1 < turns.length) {
        state.i += 1;
        state.phase = "Ready";
      } else {
        state.phase = "Review";
      }
      await db.query(
        "UPDATE rooms SET live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
      return reply({ ok: true });
    }

    if (cmd === "extendTime") {
      check(
        state.phase === "Speaking" || state.phase === "Prep",
        "Can only extend time during a live speech or prep.",
      );
      const delta = Math.max(5, Math.min(600, Number(d?.seconds || 15)));
      if (state.phase === "Prep" && state.prepPausedRemaining > 0) {
        state.prepPausedRemaining += delta;
      } else {
        const baseEnd = Math.max(now, Number(state.end || now));
        state.end = baseEnd + delta * 1000;
      }
      await db.query(
        "UPDATE rooms SET live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
      return reply({ ok: true });
    }

    if (cmd === "togglePrepPause") {
      check(state.phase === "Prep", "Prep time is not active.");
      if (state.prepPausedRemaining > 0) {
        state.end = now + state.prepPausedRemaining * 1000;
        state.prepPausedRemaining = 0;
      } else {
        state.prepPausedRemaining = Math.max(
          1,
          Math.ceil((state.end - now) / 1000),
        );
        state.end = 0;
      }
      await db.query(
        "UPDATE rooms SET live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
      return reply({ ok: true });
    }

    if (cmd === "endPrep") {
      check(state.phase === "Prep", "Prep time is not active.");
      state.phase = "Ready";
      state.end = 0;
      state.prepPausedRemaining = 0;
      await db.query(
        "UPDATE rooms SET live_state=$2::jsonb,updated=now() WHERE id=$1",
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
          const finReplySlot =
            turn.side === 0
              ? state.replySpeakers?.gov === 2
                ? 2
                : 0
              : state.replySpeakers?.opp === 3
                ? 3
                : 1;
          const finSpeaker = turn.role.includes("reply")
            ? roster[String(finReplySlot)]?.name ||
              state.c?.names?.[String(finReplySlot)] ||
              turn.team
            : state.c?.names?.[String(state.i)] || turn.team;
          state.log = [
            ...state.log,
            {
              role: turn.role,
              team: turn.team,
              side: turn.side,
              seconds: elapsed,
              text: "",
              speaker: finSpeaker,
              highlights: state.highlights || [],
              pois: {
                offered: Number(state.poiStats?.offered || 0),
                accepted: Number(state.poiStats?.accepted || 0),
                declined: Number(state.poiStats?.declined || 0),
              },
            },
          ];
        }
      }
      state.phase = "Review";
      state.end = 0;
      state.started = 0;
      state.prepPausedRemaining = 0;
      state.poi = "";
      state.until = 0;
      state.poiOffers = [];
      state.activePoi = null;
      state.poiStats = { offered: 0, accepted: 0, declined: 0 };
      state.highlights = [];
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
      let b;
      try {
        b = calculate(r.format, d?.ballot);
      } catch (e) {
        throw new Problem(
          e instanceof Error ? e.message : "Invalid ballot.",
          400,
        );
      }
      state.ballot = b;
      state.verdict = b.winner + " wins. " + b.reason;
      state.phase = "Complete";
      state.end = 0;
      const turns = order(r.format, Number(state.c?.seconds || 120));
      const finalSpeakers = turns.map((t, idx) => {
        if (t.role.includes("reply")) {
          const rSlot =
            t.side === 0
              ? state.replySpeakers?.gov === 2
                ? 2
                : 0
              : state.replySpeakers?.opp === 3
                ? 3
                : 1;
          return roster[String(rSlot)]?.name || state.c?.names?.[String(rSlot)] || t.team;
        }
        return state.c?.names?.[String(idx)] || t.team;
      });
      const finalJudge = r.judge_name || me.display || "Human judge";
      const finalJudgeUid = r.judge_uid || me.uid || null;
      const participants = buildParticipantsMap(r.format, roster);
      if (r.round_id) {
        await db.query(
          `UPDATE rounds SET log=$2::jsonb,verdict=$3,ballot=$4::jsonb,judge=$5,judge_uid=$6,speakers=$7::jsonb,participants=$8::jsonb,state='Closed',updated=now()
           WHERE id=$1`,
          [
            r.round_id,
            JSON.stringify(state.log),
            state.verdict,
            JSON.stringify(b),
            finalJudge,
            finalJudgeUid,
            JSON.stringify(finalSpeakers),
            JSON.stringify(participants),
          ],
        );
      } else {
        const newRoundId = crypto.randomUUID();
        state.id = newRoundId;
        await db.query(
          `INSERT INTO rounds(id,owner,motion,format,judge,judge_uid,speakers,participants,log,verdict,ballot,state)
           VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10,$11::jsonb,'Closed')`,
          [
            newRoundId,
            r.owner,
            r.motion,
            r.format,
            finalJudge,
            finalJudgeUid,
            JSON.stringify(finalSpeakers),
            JSON.stringify(participants),
            JSON.stringify(state.log),
            state.verdict,
            JSON.stringify(b),
          ],
        );
        await db.query("UPDATE rooms SET round_id=$2 WHERE id=$1", [
          id,
          newRoundId,
        ]);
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
      state.peerMuteSeq[targetUid] =
        Number(state.peerMuteSeq[targetUid] || 0) + 1;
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
      check(
        valid.has(slotA) && valid.has(slotB) && slotA !== slotB,
        "Select two different speaker seats to swap.",
      );
      const keyA = String(slotA);
      const keyB = String(slotB);
      const valA = roster[keyA];
      const valB = roster[keyB];
      const teamA = slotTeamIndex(r.format, slotA);
      const teamB = slotTeamIndex(r.format, slotB);
      if (valB && teamA !== teamB) {
        for (const [k, entry] of Object.entries(roster)) {
          if (k !== keyA && k !== keyB && entry.uid === valB.uid && slotTeamIndex(r.format, Number(k)) !== teamA) {
            delete roster[k];
          }
        }
      }
      if (valA && teamA !== teamB) {
        for (const [k, entry] of Object.entries(roster)) {
          if (k !== keyA && k !== keyB && entry.uid === valA.uid && slotTeamIndex(r.format, Number(k)) !== teamB) {
            delete roster[k];
          }
        }
      }
      if (valB) {
        roster[keyA] = valB;
        state.teamLocks[valB.uid] = teamA;
        state.sideLocks[valB.uid] = (slotA % 2) as 0 | 1;
      } else delete roster[keyA];
      if (valA) {
        roster[keyB] = valA;
        state.teamLocks[valA.uid] = teamB;
        state.sideLocks[valA.uid] = (slotB % 2) as 0 | 1;
      } else delete roster[keyB];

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
      nextState.sideLocks = {};
      nextState.teamLocks = {};
      if (r.format === 1) {
        const oldGov = state.replySpeakers?.gov === 2 ? 2 : 0;
        const oldOpp = state.replySpeakers?.opp === 3 ? 3 : 1;
        nextState.replySpeakers = {
          gov: (oldOpp === 3 ? 2 : 0) as 0 | 2,
          opp: (oldGov === 2 ? 3 : 1) as 1 | 3,
        };
      }
      for (const [k, entry] of Object.entries(nextRoster)) {
        if (entry?.uid) {
          nextState.teamLocks[entry.uid] = slotTeamIndex(r.format, Number(k));
          nextState.sideLocks[entry.uid] = (Number(k) % 2) as 0 | 1;
        }
      }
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
          await db.query("SELECT uid,display FROM members WHERE uid=$1", [
            targetUid,
          ])
        ).rows[0];
        check(m, "Member not found.", 404);
        const targetTeam = slotTeamIndex(r.format, slot);
        for (const [k, entry] of Object.entries(roster)) {
          if (entry.uid === m.uid && slotTeamIndex(r.format, Number(k)) !== targetTeam) {
            delete roster[k];
          }
        }
        roster[String(slot)] = { uid: m.uid, name: m.display };
        state.teamLocks[m.uid] = targetTeam;
        state.sideLocks[m.uid] = (slot % 2) as 0 | 1;
        spectators = spectators.filter((u) => u !== m.uid);
        if (r.judge_uid === m.uid) {
          await db.query(
            "UPDATE rooms SET judge_uid=NULL,judge_name='' WHERE id=$1",
            [id],
          );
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
      check(
        targetUid && targetUid !== me.uid,
        "Choose another participant to remove.",
      );
      const target = (
        await db.query("SELECT role FROM members WHERE uid=$1", [targetUid])
      ).rows[0];
      check(
        !isAdminRole(target?.role) ||
          (me.role === "super" && target?.role !== "super"),
        "Cannot kick an Admin or Super Admin.",
        403,
      );
      for (const [k, entry] of Object.entries(roster)) {
        if (entry.uid === targetUid) delete roster[k];
      }
      const nextKicked = kicked.includes(targetUid)
        ? kicked
        : [...kicked, targetUid];
      spectators = spectators.filter((u) => u !== targetUid);
      joinedUids = joinedUids.filter((u) => u !== targetUid);
      state.c.names = namesFromRoster(roster);
      state.roster = roster;
      const clearJudge = r.judge_uid === targetUid;
      await db.query(
        `UPDATE rooms SET gov_name=$2,opp_name=$3,roster=$4::jsonb,live_state=$5::jsonb,
          kicked=$6::jsonb,spectator_uids=$7::jsonb,joined_uids=$8::jsonb,
          judge_uid=CASE WHEN $9 THEN NULL ELSE judge_uid END,
          judge_name=CASE WHEN $9 THEN '' ELSE judge_name END,
          updated=now() WHERE id=$1`,
        [
          id,
          sideSummary(roster, 0),
          sideSummary(roster, 1),
          JSON.stringify(roster),
          JSON.stringify(state),
          JSON.stringify(nextKicked),
          JSON.stringify(spectators),
          JSON.stringify(joinedUids),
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
      check(
        state.phase === "Speaking",
        "Highlights are added during a live speech.",
      );
      const turns = order(r.format, Number(state.c?.seconds || 120));
      const turn = turns[state.i];
      if (turn && state.highlights.length < 40) {
        state.points[turn.side] = Number(state.points[turn.side] || 0) + 1;
        const tIdx = slotTeamIndex(r.format, state.i);
        state.teamPoints[tIdx] = Number(state.teamPoints[tIdx] || 0) + 1;
        state.reaction = mark;
        state.highlights.push({
          at: state.started
            ? Math.max(0, Math.floor((now - state.started) / 1000))
            : 0,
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
    if (advanceExpiredTimers(state, now)) {
      await db.query(
        "UPDATE rooms SET live_state=$2::jsonb,updated=now() WHERE id=$1",
        [id, JSON.stringify(state)],
      );
    }

    const spectators = parseUidList(r.spectator_uids);
    const forcedSpectator =
      spectators.includes(me.uid) && !isAdminRole(me.role);
    const isJudge = r.judge_uid === me.uid;
    const mySpeakerEntry = Object.entries(roster).find(
      ([, v]) => v.uid === me.uid,
    );
    const isSpeaker = !!mySpeakerEntry;
    const mySide = mySpeakerEntry ? Number(mySpeakerEntry[0]) % 2 : -1;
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
    const ctrl = canControlRoom(r, me);
    const micLockedForMe = Boolean(r.mute_locked) && !ctrl;
    const effectiveMic = canSendMedia && !micLockedForMe && !!d?.mic;

    // Camera-on-turn rule:
    // - Judge and Admin Moderator can always show camera.
    // - During Lobby/Prep/Review, seated speakers can preview/use camera.
    // - During Ready/Speaking, ONLY the active floor speaker (+ Judge/Admin) can broadcast camera!
    const isMyFloorTurn = isFloorSpeaker(
      me.uid,
      r.format,
      Number(state.c?.seconds || 120),
      state.i,
      roster,
      state.replySpeakers,
    );
    const canShowCam =
      canSendMedia &&
      (isJudge ||
        myRole === "admin" ||
        state.phase === "Lobby" ||
        state.phase === "Prep" ||
        state.phase === "Review" ||
        isMyFloorTurn);
    const effectiveCam = canShowCam && !!d?.cam;

    // Prune stale peers (> 35s) and old ghost sessions (> 22s) so switching tabs/apps never drops live audio
    if (Math.random() < 0.25) {
      await db.query("DELETE FROM room_peers WHERE room_id=$1 AND seen<$2", [
        id,
        now - 35000,
      ]);
    }
    await db.query(
      "DELETE FROM room_peers WHERE room_id=$1 AND uid=$2 AND peer_id<>$3 AND seen<$4",
      [id, me.uid, peerId, now - 22000],
    );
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

    // Process outgoing WebRTC signals (offers / answers / trickle ICE candidates)
    if (Math.random() < 0.2) {
      await db.query("DELETE FROM room_signals WHERE created<$1", [now - 60000]);
    }
    if (Array.isArray(d?.signals) && d.signals.length > 0) {
      const activePeers = new Set(
        (
          await db.query(
            "SELECT peer_id FROM room_peers WHERE room_id=$1 AND seen>=$2",
            [id, now - 38000],
          )
        ).rows.map((row: any) => String(row.peer_id)),
      );
      for (const sig of d.signals.slice(0, 40)) {
        const to = str(sig?.to, 64);
        const kind =
          sig?.kind === "offer" || sig?.kind === "answer" || sig?.kind === "ice"
            ? sig.kind
            : "";
        const sdp = typeof sig?.sdp === "string" ? sig.sdp : "";
        const maxLen = kind === "ice" ? 4000 : 48000;
        if (!to || !kind || !sdp || sdp.length > maxLen || !activePeers.has(to))
          continue;
        if (kind !== "ice") {
          await db.query(
            "DELETE FROM room_signals WHERE room_id=$1 AND from_peer=$2 AND to_peer=$3 AND kind=$4",
            [id, peerId, to, kind],
          );
        }
        await db.query(
          "INSERT INTO room_signals(room_id,from_peer,to_peer,kind,sdp,created) VALUES($1,$2,$3,$4,$5,$6)",
          [id, peerId, to, kind, sdp, now],
        );
      }
    }

    // Pop incoming signals addressed to this peer (ordered oldest-first so offers arrive before ICE)
    const incomingSignals = (
      await db.query(
        `WITH popped AS (
           DELETE FROM room_signals WHERE to_peer=$1 AND room_id=$2
           RETURNING id,from_peer,kind,sdp
         )
         SELECT id,from_peer,kind,sdp FROM popped ORDER BY id ASC`,
        [peerId, id],
      )
    ).rows;

    // Fetch all live peers in this room (newest seen first so reconnected tabs win lookups)
    const peers = (
      await db.query(
        `SELECT peer_id,uid,display,club_role,room_role,mic,cam
         FROM room_peers WHERE room_id=$1 AND seen>=$2 ORDER BY seen DESC`,
        [id, now - 35000],
      )
    ).rows;

    // Fetch profile picture metadata for all participants (roster + peers + judge)
    const uidSet = new Set<string>();
    uidSet.add(me.uid);
    if (r.judge_uid) uidSet.add(r.judge_uid);
    for (const v of Object.values(roster)) uidSet.add(v.uid);
    for (const p of peers) uidSet.add(p.uid);
    const uidList = Array.from(uidSet);
    const avatars: Record<string, { has_avatar: boolean; avatar_v: number }> =
      {};
    if (uidList.length > 0) {
      const avRows = (
        await db.query(
          "SELECT uid, (avatar IS NOT NULL) AS has_avatar, avatar_v FROM members WHERE uid = ANY($1::text[])",
          [uidList],
        )
      ).rows;
      for (const row of avRows) {
        avatars[row.uid] = {
          has_avatar: !!row.has_avatar,
          avatar_v: Number(row.avatar_v || 0),
        };
      }
    }

    // Strip private prep notes so each team ONLY sees their own team's prep pad!
    // In BP, OG/OO/CG/CO each have strictly isolated pads; in AP, Gov/Opp each have isolated pads.
    // Judge, Moderator, Admin, and Super Admin (ctrl) have full oversight across all prep pads.
    const myTeam = mySpeakerEntry
      ? slotTeamIndex(r.format, Number(mySpeakerEntry[0]))
      : -1;
    const myTeamKey = mySpeakerEntry
      ? slotTeamKey(r.format, Number(mySpeakerEntry[0]))
      : "";
    const myPrepNote = myTeamKey ? state.prepNotes?.[myTeamKey] || "" : "";
    const allPrepNotes =
      ctrl && state.phase === "Prep" ? { ...(state.prepNotes || {}) } : undefined;
    const myLockedSide =
      !isAdmin && state.sideLocks?.[me.uid] !== undefined
        ? Number(state.sideLocks[me.uid])
        : -1;
    const myLockedTeam =
      !isAdmin && state.teamLocks?.[me.uid] !== undefined
        ? Number(state.teamLocks[me.uid])
        : -1;

    // During Prep, hide mic/cam activity of peers in OTHER private breakout rooms from non-controllers
    const visiblePeers =
      state.phase === "Prep" && !ctrl
        ? peers.map((p: any) => {
            const pIsController =
              p.uid === r.judge_uid || isAdminRole(p.club_role);
            if (pIsController || p.uid === me.uid) return p;
            const pEntry = Object.entries(roster).find(
              ([, v]) => v.uid === p.uid,
            );
            const pTeam = pEntry
              ? slotTeamIndex(r.format, Number(pEntry[0]))
              : -1;
            const samePrepRoom =
              myTeam !== -1 && pTeam === myTeam && myRole !== "audience";
            return samePrepRoom ? p : { ...p, mic: false, cam: false };
          })
        : peers;

    const publicState = { ...state };
    delete publicState.prepNotes;

    // Touch room timestamp at most once every 30s to eliminate row-lock pile-ups under high load
    await db.query(
      "UPDATE rooms SET updated=now() WHERE id=$1 AND updated < now() - interval '30 seconds'",
      [id],
    );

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
        live_state: publicState,
      },
      myRole,
      myLockedSide,
      myLockedTeam,
      forcedSpectator,
      canControl: ctrl,
      canClose: canCloseRoom(r, me),
      canShowCam,
      myPrepNote,
      ...(allPrepNotes ? { allPrepNotes } : {}),
      avatars,
      peers: visiblePeers,
      signals: incomingSignals,
      serverNow: now,
    });
  }

  if (task === "roomLeavePeer") {
    const peerId = str(d?.peerId, 64);
    const roomId = uuid(d?.id) ? d.id : null;
    if (peerId) {
      await db.query("DELETE FROM room_peers WHERE peer_id=$1 AND uid=$2", [
        peerId,
        me.uid,
      ]);
      await db.query(
        "DELETE FROM room_signals WHERE from_peer=$1 OR to_peer=$1",
        [peerId],
      );
    }
    // If the debater released all their speaker seats BEFORE leaving the room,
    // clear their side lock & joined_uids entry so they can rejoin as Judge from Sessions.
    if (roomId) {
      const r = (
        await db.query(
          "SELECT id,format,judge_uid,roster,live_state,joined_uids FROM rooms WHERE id=$1 FOR UPDATE",
          [roomId],
        )
      ).rows[0];
      if (r) {
        const roster = parseRoster(r.roster, r.format);
        const stillSeated = Object.values(roster).some((e) => e.uid === me.uid);
        const isJudge = r.judge_uid === me.uid;
        if (!stillSeated && !isJudge) {
          const state = ensureLiveState(r, roster);
          const joined = parseUidList(r.joined_uids);
          const hadLock =
            state.sideLocks?.[me.uid] !== undefined ||
            state.teamLocks?.[me.uid] !== undefined;
          const nextJoined = joined.filter((u) => u !== me.uid);
          if (hadLock || nextJoined.length !== joined.length) {
            delete state.sideLocks[me.uid];
            delete state.teamLocks[me.uid];
            await db.query(
              "UPDATE rooms SET live_state=$2::jsonb,joined_uids=$3::jsonb,updated=now() WHERE id=$1",
              [roomId, JSON.stringify(state), JSON.stringify(nextJoined)],
            );
          }
        }
      }
    }
    return reply({ ok: true });
  }

  check(false, "Unknown room action.");
}
