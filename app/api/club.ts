import { after } from "next/server";
import {
  type DB,
  Problem,
  clearSessionCache,
  fastQuery,
  hasSession,
  rawSessionId,
  user,
  reply,
  requireThat as check,
  validateGmail,
} from "./db";
import {
  OFFICIAL_GMAIL,
  isMailConfigured,
  senderGmail,
  sendGmail,
} from "./mailer";
import { teamsFor } from "../score";
import { pushPublicKey, sendPush } from "./push";
const str = (v: unknown, n: number) =>
  typeof v === "string" ? v.trim().slice(0, n) : "";
const uuid = (s: unknown) =>
  typeof s === "string" &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s);
export async function avatarImage(req: Request, u: URL) {
  const ok = await hasSession(rawSessionId(req));
  check(ok, "Sign in first.", 401);
  const uid = u.searchParams.get("uid");
  check(uuid(uid), "Invalid member.");
  const row = (
    await fastQuery(
      "SELECT avatar,avatar_mime FROM iubdc.members WHERE uid=$1 AND avatar IS NOT NULL",
      [uid],
    )
  ).rows[0];
  check(row, "Avatar unavailable.", 404);
  return new Response(new Uint8Array(row.avatar), {
    headers: {
      "Content-Type": row.avatar_mime,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400, immutable",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
export async function saveAvatar(db: DB, req: Request, blob: Blob) {
  const me = await user(db, req);
  check(me, "Sign in first.", 401);
  check(
    blob.size > 0 && blob.size <= 420000,
    "Choose a JPEG, PNG or WebP image up to 400 KB.",
  );
  const mime = blob.type.split(";")[0].toLowerCase();
  const buf = Buffer.from(await blob.arrayBuffer());
  const jpeg =
    mime === "image/jpeg" &&
    buf.length >= 3 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff;
  const png =
    mime === "image/png" &&
    buf.length >= 8 &&
    buf.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  const webp =
    mime === "image/webp" &&
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP";
  check(jpeg || png || webp, "Choose a JPEG, PNG or WebP image.");
  await db.query(
    "UPDATE members SET avatar=$1,avatar_mime=$2,avatar_v=avatar_v+1 WHERE uid=$3",
    [buf, mime, me.uid],
  );
  return reply({ ok: true });
}
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function parseAvailability(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  const out: { day: string; from: string; to: string; note: string }[] = [];
  for (const item of raw.slice(0, 10)) {
    if (!item || typeof item !== "object") continue;
    const day = str((item as any).day, 8);
    const from = str((item as any).from, 5);
    const to = str((item as any).to, 5);
    const note = str((item as any).note, 80);
    if (
      !(DAYS as readonly string[]).includes(day) ||
      !TIME_RE.test(from) ||
      !TIME_RE.test(to) ||
      from >= to
    ) {
      continue;
    }
    out.push({ day, from, to, note });
  }
  out.sort(
    (a, b) =>
      DAYS.indexOf(a.day as (typeof DAYS)[number]) -
        DAYS.indexOf(b.day as (typeof DAYS)[number]) ||
      a.from.localeCompare(b.from),
  );
  return out;
}

function fmt12Server(hhmm: string) {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${mStr || "00"} ${ampm}`;
}

function formatAvailabilitySummary(
  slots: { day: string; from: string; to: string; note?: string }[],
) {
  if (!slots.length) return "No available time slots currently listed.";
  const shown = slots.slice(0, 4).map(
    (s) =>
      `${s.day} ${fmt12Server(s.from)}–${fmt12Server(s.to)}${s.note ? ` (${s.note})` : ""}`,
  );
  if (slots.length > 4) shown.push(`+${slots.length - 4} more`);
  return shown.join(" · ");
}

async function computeDebateRecord(
  rows: (s: string, ...args: unknown[]) => Promise<any[]>,
  targetUid: string,
  targetDisplay: string,
) {
  const myRounds = await rows(
    `SELECT id,owner,created,format,judge,judge_uid,motion,speakers,participants,log,
            CASE WHEN state='Live' AND updated < now()-interval '2 hours' THEN 'Interrupted' ELSE state END AS state,
            ballot,verdict
     FROM rounds
     WHERE judge_uid=$1
        OR participants ? $1
        OR lower(judge)=lower($2)
        OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(speakers) sp WHERE lower(sp)=lower($2))
     ORDER BY created DESC
     LIMIT 60`,
    targetUid,
    targetDisplay,
  );
  const activeLobbyRooms = await rows(
    `SELECT id,motion,format,judge_uid,roster,stage,created
     FROM rooms
     WHERE round_id IS NULL
       AND ((stage='Lobby' AND updated > now() - interval '6 hours')
         OR (stage='Live' AND updated > now() - interval '4 hours'))
       AND (judge_uid=$1 OR EXISTS(SELECT 1 FROM jsonb_each(roster) e WHERE e.value->>'uid'=$1))`,
    targetUid,
  );

  let debated = 0;
  let judged = 0;
  let wins = 0;
  let losses = 0;
  let scoreSum = 0;
  let scoreCount = 0;
  const recent: any[] = [];

  for (const r of myRounds) {
    const partMap =
      r.participants && typeof r.participants === "object"
        ? (r.participants as Record<
            string,
            { side: number; team: string; roles?: string[]; name?: string }
          >)
        : {};
    const myPart = partMap[targetUid];
    const isJudge =
      r.judge_uid === targetUid ||
      (!r.judge_uid &&
        !myPart &&
        String(r.judge || "").toLowerCase() === targetDisplay.toLowerCase());
    const teams = teamsFor(r.format);
    let myTeam = myPart?.team || "";
    const myRoles = Array.isArray(myPart?.roles) ? myPart.roles : [];
    if (!isJudge && !myTeam && Array.isArray(r.speakers)) {
      const spIdx = (r.speakers as string[]).findIndex(
        (sp) => String(sp || "").toLowerCase() === targetDisplay.toLowerCase(),
      );
      if (spIdx >= 0) {
        myTeam =
          r.format === 2
            ? (spIdx < 4 ? "Opening " : "Closing ") +
              (spIdx % 2 === 0 ? "Government" : "Opposition")
            : spIdx % 2 === 0
              ? "Government"
              : "Opposition";
      }
    }
    if (!isJudge && !myTeam) continue;

    const ballot = r.ballot && typeof r.ballot === "object" ? r.ballot : null;
    const teamIdx = myTeam ? teams.indexOf(myTeam) : -1;
    let outcome: "won" | "lost" | "judged" | "pending" | "interrupted" =
      r.state === "Interrupted" ? "interrupted" : "pending";
    if (isJudge) {
      judged++;
      outcome = r.state === "Interrupted" && !ballot?.winner ? "interrupted" : "judged";
    } else {
      debated++;
      if (ballot?.winner) {
        if (ballot.winner === myTeam) {
          wins++;
          outcome = "won";
        } else {
          losses++;
          outcome = "lost";
        }
      }
    }

    const myScore =
      !isJudge && teamIdx >= 0 && Array.isArray(ballot?.totals)
        ? Number(ballot.totals[teamIdx])
        : null;
    if (myScore !== null && !Number.isNaN(myScore)) {
      scoreSum += myScore;
      scoreCount++;
    }

    const logArr = Array.isArray(r.log) ? r.log : [];
    const highlights: { at: number; label: string; role: string }[] = [];
    for (const sp of logArr) {
      if (!Array.isArray(sp?.highlights)) continue;
      const belongsToMe =
        isJudge ||
        (myRoles.length > 0 && myRoles.includes(sp.role)) ||
        sp.team === myTeam ||
        String(sp.speaker || "").toLowerCase() === targetDisplay.toLowerCase();
      if (!belongsToMe) continue;
      for (const h of sp.highlights) {
        if (h?.label) {
          highlights.push({
            at: Number(h.at || 0),
            label: String(h.label),
            role: String(sp.role || ""),
          });
        }
      }
    }

    recent.push({
      id: r.id,
      motion: r.motion,
      format: r.format,
      created: r.created,
      role: isJudge ? "judge" : "debater",
      team: isJudge ? "Judge" : myTeam,
      roles: myRoles,
      outcome,
      winner: ballot?.winner || "",
      myScore,
      teamFeedback:
        !isJudge && teamIdx >= 0 && Array.isArray(ballot?.teamFeedback)
          ? String(ballot.teamFeedback[teamIdx] || "")
          : "",
      judgeReason: String(ballot?.reason || r.verdict || ""),
      judgeName: String(r.judge || "Human judge"),
      checked:
        !isJudge && teamIdx >= 0 && Array.isArray(ballot?.checked?.[teamIdx])
          ? ballot.checked[teamIdx]
          : [],
      highlights,
      ballot: ballot || undefined,
    });
  }

  for (const rm of activeLobbyRooms) {
    if (rm.judge_uid === targetUid) judged++;
    else debated++;
  }

  const decided = wins + losses;
  return {
    sessionsJoined: debated + judged,
    debated,
    judged,
    wins,
    losses,
    winRate: decided > 0 ? Math.round((wins / decided) * 100) : null,
    avgScore: scoreCount > 0 ? Math.round((scoreSum / scoreCount) * 10) / 10 : null,
    recent,
  };
}

export async function club(db: DB, req: Request, d: any) {
  const me = await user(db, req),
    root = me?.role === "super",
    admin = root || me?.role === "admin",
    uid = me?.uid;
  const query = (s: string, ...args: unknown[]) => db.query(s, args);
  const rows = async (s: string, ...args: unknown[]) =>
    (await query(s, ...args)).rows;
  const event = str(d.event, 64);
  const op = d.action;
  if (op !== "read") {
    check(me, "Sign in first.", 401);
    if (
      [
        "role",
        "deleteMember",
        "deleteRound",
        "deleteEvent",
        "editMember",
        "notify",
      ].includes(op)
    )
      check(root, "Only IUBDC can perform this action.", 403);
    if (
      [
        "create",
        "draw",
        "cancel",
        "winner",
        "finish",
        "editEvent",
        "announce",
        "deleteAnnouncement",
      ].includes(op)
    )
      check(admin, "Administrator access required.", 403);
    switch (op) {
      case "memberProfile": {
        const targetUid = str(d.uid, 64);
        check(targetUid, "Choose a member.");
        const target = (
          await rows(
            `SELECT m.uid,m.display,m.handle,m.email,m.club,m.bio,m.preferred,m.role,m.availability,
                    (m.avatar IS NOT NULL) AS has_avatar,m.avatar_v,
                    m.created,m.last_login,m.logins,(m.reset_requested IS NOT NULL) AS reset_requested,
                    EXISTS(SELECT 1 FROM tokens t WHERE t.uid=m.uid AND t.expires>now() AND t.seen>now()-interval '5 minutes') AS online,
                    (SELECT count(*)::int FROM follows f WHERE f.following_uid=m.uid) AS followers_count,
                    (SELECT count(*)::int FROM follows f WHERE f.follower_uid=m.uid) AS following_count,
                    EXISTS(SELECT 1 FROM follows f WHERE f.follower_uid=$2 AND f.following_uid=m.uid) AS is_following
             FROM members m WHERE m.uid=$1`,
            targetUid,
            uid,
          )
        )[0];
        check(target, "Member not found.", 404);
        const record = await computeDebateRecord(rows, target.uid, target.display);
        const publicProfile = {
          uid: target.uid,
          display: target.display,
          handle: target.handle,
          club: target.club,
          bio: target.bio,
          preferred: target.preferred,
          role: target.role,
          availability: Array.isArray(target.availability) ? target.availability : [],
          has_avatar: !!target.has_avatar,
          avatar_v: Number(target.avatar_v || 0),
          online: !!target.online,
          followers_count: Number(target.followers_count || 0),
          following_count: Number(target.following_count || 0),
          is_following: !!target.is_following,
        };
        if (!root) {
          return reply({
            profile: publicProfile,
            record: {
              sessionsJoined: record.sessionsJoined,
              debated: record.debated,
              judged: record.judged,
              wins: record.wins,
              losses: record.losses,
              recent: record.recent.slice(0, 15),
            },
            analytics: null,
          });
        }
        // Full overall analytics strictly for Super Admin ONLY
        const [extra] = await rows(
          `SELECT
            (SELECT count(*)::int FROM rounds WHERE owner=$1) AS hosted_rounds,
            (SELECT count(*)::int FROM rooms WHERE owner=$1) AS active_rooms,
            (SELECT count(*)::int FROM motion_briefs WHERE created_by=$1) AS briefs_created,
            (SELECT count(*)::int FROM tokens WHERE uid=$1 AND expires>now()) AS active_devices`,
          target.uid,
        );
        const tournaments = await rows(
          `SELECT e.id,e.title,e.stage,e.format,e.starts,en.team
           FROM entries en JOIN events e ON e.id=en.event
           WHERE en.uid=$1 ORDER BY e.starts DESC LIMIT 20`,
          target.uid,
        );
        return reply({
          profile: publicProfile,
          record,
          analytics: {
            email: target.email || "",
            created: target.created,
            last_login: target.last_login,
            logins: Number(target.logins || 0),
            reset_requested: !!target.reset_requested,
            hosted_rounds: Number(extra?.hosted_rounds || 0),
            active_rooms: Number(extra?.active_rooms || 0),
            briefs_created: Number(extra?.briefs_created || 0),
            active_devices: Number(extra?.active_devices || 0),
            winRate: record.winRate,
            avgScore: record.avgScore,
            tournaments,
          },
        });
      }
      case "notifications": {
        const list = await rows(
          `SELECT n.id,n.actor_uid,n.kind,n.title,n.body,n.seen,n.created,
                  m.display AS actor_display,m.handle AS actor_handle,m.role AS actor_role,
                  (m.avatar IS NOT NULL) AS actor_has_avatar,coalesce(m.avatar_v,0) AS actor_avatar_v
           FROM notifications n
           LEFT JOIN members m ON m.uid=n.actor_uid
           WHERE n.uid=$1
           ORDER BY n.created DESC
           LIMIT 30`,
          uid,
        );
        const unread = list.filter((n) => !n.seen).length;
        const followedSchedules = await rows(
          `SELECT m.uid,m.display,m.handle,m.club,m.preferred,m.availability,
                  (m.avatar IS NOT NULL) AS has_avatar,m.avatar_v,
                  EXISTS(SELECT 1 FROM tokens t WHERE t.uid=m.uid AND t.expires>now() AND t.seen>now()-interval '5 minutes') AS online
           FROM follows f
           JOIN members m ON m.uid=f.following_uid
           WHERE f.follower_uid=$1 AND jsonb_array_length(m.availability) > 0
           ORDER BY online DESC, m.display ASC`,
          uid,
        );
        return reply({
          notifications: list,
          unread,
          followedSchedules,
        });
      }
      case "markNotificationsRead": {
        const notifId = str(d.id, 64);
        if (notifId) {
          await query(
            "UPDATE notifications SET seen=true WHERE id=$1 AND uid=$2",
            notifId,
            uid,
          );
        } else {
          await query(
            "UPDATE notifications SET seen=true WHERE uid=$1 AND NOT seen",
            uid,
          );
        }
        const left = (
          await rows(
            "SELECT count(*)::int AS c FROM notifications WHERE uid=$1 AND NOT seen",
            uid,
          )
        )[0];
        return reply({ ok: true, unread: Number(left?.c || 0) });
      }
      case "clearNotifications": {
        const notifId = str(d.id, 64);
        if (notifId) {
          await query(
            "DELETE FROM notifications WHERE id=$1 AND uid=$2",
            notifId,
            uid,
          );
        } else {
          await query("DELETE FROM notifications WHERE uid=$1", uid);
        }
        const left = (
          await rows(
            "SELECT count(*)::int AS c FROM notifications WHERE uid=$1 AND NOT seen",
            uid,
          )
        )[0];
        return reply({ ok: true, unread: Number(left?.c || 0) });
      }
      case "pushSubscribe": {
        const endpoint = str(d.endpoint, 2048);
        const p256dh = str(d.p256dh, 256);
        const auth = str(d.auth, 128);
        check(
          endpoint.startsWith("https://") && p256dh.length > 10 && auth.length > 6,
          "Invalid push subscription.",
        );
        await query(
          `INSERT INTO push_subs(endpoint, uid, p256dh, auth)
           VALUES($1, $2, $3, $4)
           ON CONFLICT(endpoint) DO UPDATE SET uid=$2, p256dh=$3, auth=$4, created=now()`,
          endpoint,
          uid,
          p256dh,
          auth,
        );
        return reply({ ok: true });
      }
      case "pushUnsubscribe": {
        const endpoint = str(d.endpoint, 2048);
        if (endpoint) {
          await query(
            "DELETE FROM push_subs WHERE endpoint=$1 AND uid=$2",
            endpoint,
            uid,
          );
        } else {
          await query("DELETE FROM push_subs WHERE uid=$1", uid);
        }
        return reply({ ok: true });
      }
      case "availability": {
        const slots = parseAvailability(d.availability);
        await query(
          "UPDATE members SET availability=$1::jsonb WHERE uid=$2",
          JSON.stringify(slots),
          uid,
        );
        // Notify all followers when a debater posts or updates their available debate times
        const followers = await rows(
          `SELECT f.follower_uid, m.email
           FROM follows f
           JOIN members m ON m.uid=f.follower_uid
           WHERE f.following_uid=$1 AND f.follower_uid<>$1`,
          uid,
        );
        if (followers.length > 0 && slots.length > 0) {
          const title = `${me.display} updated their available debate times`;
          const body = formatAvailabilitySummary(slots);
          const ids = followers.map(() => crypto.randomUUID());
          const recipientUids = followers.map((f) => f.follower_uid);
          await query(
            `INSERT INTO notifications(id, uid, actor_uid, kind, title, body)
             SELECT u.id, u.uid, $3, 'availability', $4, $5
             FROM unnest($1::text[], $2::text[]) AS u(id, uid)`,
            ids,
            recipientUids,
            uid,
            title,
            body,
          );
          await sendPush(rows, query, recipientUids, {
            title: `${me.display} is free to debate`,
            body,
            url: "/debaters",
            tag: "avail-" + uid,
            kind: "availability",
          });
          if (isMailConfigured()) {
            const bccEmails = followers
              .map((f) => String(f.email || "").trim())
              .filter(
                (e) => e && e.toLowerCase() !== senderGmail.toLowerCase(),
              );
            if (bccEmails.length > 0) {
              const mailPayload = {
                to: senderGmail,
                bcc: bccEmails,
                subject: `IUBDC · ${me.display} is free to debate`,
                text: `${me.display} (@${me.handle}) updated their available debate times on IUBDC:\n\n${body}\n\nVisit https://iubdc.vercel.app/profile to view their profile and set up a debate room.`,
              };
              try {
                after(async () => {
                  await sendGmail(mailPayload).catch(() => {});
                });
              } catch {
                await sendGmail(mailPayload).catch(() => {});
              }
            }
          }
        }
        break;
      }
      case "follow": {
        const targetUid = str(d.targetUid, 64);
        check(targetUid && targetUid !== uid, "Choose another debater to follow.");
        const targetRow = (
          await rows(
            "SELECT uid,display,handle,availability FROM members WHERE uid=$1",
            targetUid,
          )
        )[0];
        check(targetRow, "Debater not found.", 404);
        if (d.follow === false) {
          await query(
            "DELETE FROM follows WHERE follower_uid=$1 AND following_uid=$2",
            uid,
            targetUid,
          );
          await query(
            "UPDATE notifications SET seen=true WHERE uid=$1 AND actor_uid=$2 AND kind='availability' AND NOT seen",
            uid,
            targetUid,
          );
        } else {
          const ins = await query(
            "INSERT INTO follows(follower_uid,following_uid) VALUES($1,$2) ON CONFLICT DO NOTHING",
            uid,
            targetUid,
          );
          const avail = Array.isArray(targetRow.availability)
            ? targetRow.availability
            : [];
          if (ins.rowCount) {
            const followNotifId = crypto.randomUUID();
            const followBody = `@${me.handle}${me.club ? " · " + me.club : ""} is now following your profile and debate availability.`;
            // 1. Notify the person being followed (targetUid)
            await query(
              `INSERT INTO notifications(id, uid, actor_uid, kind, title, body)
               VALUES($1, $2, $3, 'follow', $4, $5)`,
              followNotifId,
              targetUid,
              uid,
              `${me.display} started following you`,
              followBody,
            );
            await sendPush(rows, query, [targetUid], {
              title: `${me.display} started following you`,
              body: followBody,
              url: "/debaters",
              tag: "notif-" + followNotifId,
              kind: "follow",
            });
            // 2. Notify the follower (uid) with confirmation + the followed debater's availability
            await query(
              `INSERT INTO notifications(id, uid, actor_uid, kind, title, body)
               VALUES($1, $2, $3, $4, $5, $6)`,
              crypto.randomUUID(),
              uid,
              targetUid,
              avail.length > 0 ? "availability" : "follow",
              `You are now following ${targetRow.display}`,
              avail.length > 0
                ? `Free to debate: ${formatAvailabilitySummary(avail)}`
                : `You will be notified here when @${targetRow.handle} posts available debate times.`,
            );
          }
        }
        break;
      }
      case "completeTour": {
        await query(
          "UPDATE members SET tour_completed=true WHERE uid=$1",
          uid,
        );
        return reply({ ok: true });
      }
      case "profile":
      case "editMember": {
        const name = str(d.name, 40);
        check(
          name && [0, 1, 2].includes(d.format),
          "Enter a name and select a format.",
        );
        const targetUid = op === "profile" ? uid : str(d.uid, 64);
        const existingRow = (
          await rows("SELECT email FROM members WHERE uid=$1", targetUid)
        )[0];
        const existingEmail = String(existingRow?.email || "").trim().toLowerCase();
        const rawEmail = str(d.email, 120);
        let email = "";
        if (rawEmail) {
          if (existingEmail && rawEmail.toLowerCase() === existingEmail) {
            email = existingEmail;
          } else {
            const gmail = validateGmail(rawEmail);
            check(gmail.ok, gmail.ok ? "" : gmail.error);
            if (gmail.ok) email = gmail.email;
          }
        }
        if (email) {
          const taken = (
            await query(
              "SELECT 1 FROM members WHERE lower(email)=$1 AND uid<>$2",
              email,
              targetUid,
            )
          ).rowCount;
          check(!taken, "That email address is already registered.", 409);
        }
        const clubText = str(d.club, 80);
        const bioText = str(d.bio, 240);
        const markDone = op === "profile" && Boolean(clubText && bioText);
        const r = await query(
          "UPDATE members SET display=$1,club=$2,bio=$3,preferred=$4,email=CASE WHEN $5='' THEN email ELSE $5 END,profile_completed=CASE WHEN $8 THEN true ELSE profile_completed END WHERE uid=$6 AND (role!='super' OR uid=$7)",
          name,
          clubText,
          bioText,
          d.format,
          email,
          targetUid,
          uid,
          markDone,
        );
        check(r.rowCount, "Profile cannot be edited.", 403);
        break;
      }
      case "notify": {
        const subject = str(d.subject, 120);
        const message = str(d.message, 2000);
        check(subject && message, "Enter a subject and message.");
        const targetUid = str(d.uid, 64) || null;
        const targets = targetUid
          ? await rows(
              "SELECT email FROM members WHERE email<>'' AND uid=$1 ORDER BY created ASC",
              targetUid,
            )
          : await rows(
              "SELECT email FROM members WHERE email<>'' AND lower(email)<>lower($1) ORDER BY created ASC",
              OFFICIAL_GMAIL,
            );
        const recipients = targets.map((r: any) => String(r.email));
        check(
          recipients.length > 0,
          targetUid
            ? "That member does not have an email address saved yet."
            : "No registered members have an email address saved yet (only club account " +
                OFFICIAL_GMAIL +
                " exists). Debaters get added automatically as soon as they register or save their email in Edit profile.",
        );
        const toAddr = targetUid ? recipients[0] : senderGmail;
        const bccList = targetUid ? [] : recipients;
        check(
          isMailConfigured(),
          "Direct email sending needs GMAIL_APP_PASSWORD for " +
            senderGmail +
            " configured in Vercel Environment Variables (and .env.local for localhost).",
          503,
        );
        try {
          await sendGmail({
            to: toAddr,
            bcc: bccList,
            subject,
            text: message,
          });
        } catch (err) {
          throw new Problem(
            err instanceof Error ? err.message : "Could not send email.",
            502,
          );
        }
        return reply({
          ok: true,
          sent: recipients.length,
          from: senderGmail,
          to: toAddr,
          bcc: bccList,
        });
      }
      case "announce": {
        const title = str(d.title, 120);
        const body = str(d.body, 1200);
        check(title && body, "Enter an announcement title and message.");
        const audience = ["all", "members", "admins"].includes(String(d.audience || ""))
          ? String(d.audience)
          : "all";
        const targets =
          audience === "members"
            ? await rows("SELECT uid FROM members WHERE role='member'")
            : audience === "admins"
              ? await rows(
                  "SELECT uid FROM members WHERE role IN ('admin','super')",
                )
              : await rows("SELECT uid FROM members");
        const recipientUids = targets.map((r: any) => String(r.uid));
        check(
          recipientUids.length > 0,
          "No matching members found for this audience.",
        );
        const ids = recipientUids.map(() => crypto.randomUUID());
        await query(
          `INSERT INTO notifications(id, uid, actor_uid, kind, title, body)
           SELECT u.id, u.uid, $3, 'announcement', $4, $5
           FROM unnest($1::text[], $2::text[]) AS u(id, uid)`,
          ids,
          recipientUids,
          uid,
          title,
          body,
        );
        await sendPush(rows, query, recipientUids, {
          title: `IUBDC · ${title}`,
          body,
          url: "/profile",
          tag: "announce-" + ids[0],
          kind: "announcement",
        });
        return reply({
          ok: true,
          sent: recipientUids.length,
          audience,
        });
      }
      case "deleteAnnouncement": {
        const annId = str(d.id, 64);
        check(annId, "Select an announcement to remove.");
        const sample = (
          await rows(
            "SELECT actor_uid,title,body,created FROM notifications WHERE id=$1 AND kind='announcement'",
            annId,
          )
        )[0];
        check(sample, "Announcement not found.", 404);
        check(
          root || sample.actor_uid === uid,
          "You can only delete announcements you posted.",
          403,
        );
        await query(
          `DELETE FROM notifications
           WHERE kind='announcement'
             AND actor_uid IS NOT DISTINCT FROM $1
             AND title=$2
             AND body=$3
             AND abs(extract(epoch FROM (created - $4::timestamptz))) <= 10`,
          sample.actor_uid,
          sample.title,
          sample.body,
          sample.created,
        );
        break;
      }
      case "removeAvatar":
        await query(
          "UPDATE members SET avatar=NULL,avatar_mime=NULL,avatar_v=avatar_v+1 WHERE uid=$1",
          uid,
        );
        break;
      case "role":
      case "deleteMember": {
        if (op === "role")
          check(
            (
              await query(
                "UPDATE members SET role=$1 WHERE uid=$2 AND role!='super'",
                d.admin ? "admin" : "member",
                d.uid,
              )
            ).rowCount,
            "Cannot change owner.",
          );
        else {
          await query(
            "DELETE FROM entries WHERE uid=$1 AND event IN (SELECT id FROM events WHERE stage='Registration')",
            d.uid,
          );
          check(
            (
              await query(
                "DELETE FROM members WHERE uid=$1 AND role!='super'",
                d.uid,
              )
            ).rowCount,
            "Cannot remove owner.",
          );
          clearSessionCache();
        }
        break;
      }
      case "deleteRound":
        await query("DELETE FROM rounds WHERE id=$1", d.id);
        break;
      case "deleteEvent":
        await query("DELETE FROM events WHERE id=$1", event);
        break;
      case "create":
      case "editEvent": {
        const title = str(d.title, 90);
        check(
          title &&
            Number.isSafeInteger(d.starts) &&
            d.starts > Date.now() &&
            [0, 1, 2].includes(d.format),
          "Enter a tournament title and future start time.",
        );
        if (op === "create")
          await query(
            "INSERT INTO events(id,title,starts,format,details,owner) VALUES ($1,$2,$3,$4,$5,$6)",
            crypto.randomUUID(),
            title,
            d.starts,
            d.format,
            str(d.details, 700),
            uid,
          );
        else
          check(
            (
              await query(
                "UPDATE events SET title=$1,starts=$2,details=$3 WHERE id=$4 AND stage='Registration'",
                title,
                d.starts,
                str(d.details, 700),
                event,
              )
            ).rowCount,
            "Registration already closed.",
          );
        break;
      }
      case "withdraw":
      case "register":
      case "draw": {
        const e = (
          await rows("SELECT * FROM events WHERE id=$1 FOR UPDATE", event)
        )[0];
        check(e?.stage === "Registration", "Registration closed.");
        if (op === "withdraw") {
          await query(
            "DELETE FROM entries WHERE event=$1 AND uid=$2",
            event,
            uid,
          );
          break;
        }
        if (op === "register") {
          const team = str(d.team, 60);
          check(team, "Enter your team name.");
          check(
            (
              await query(
                "INSERT INTO entries VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
                event,
                uid,
                team,
              )
            ).rowCount,
            "Already registered or team name taken.",
          );
          break;
        }
        const entries = await rows(
          "SELECT uid FROM entries WHERE event=$1 ORDER BY random()",
          event,
        );
        check(
          entries.length >= 2 && !(entries.length % 2) && entries.length <= 100,
          "Draw requires 2–100 teams and an even count.",
        );
        const motion = JSON.stringify(d.motion);
        check(
          d.motion?.title &&
            motion.length <= 22000 &&
            /^https:\/\/(hellomotions\.org|debatedata\.io)\//.test(
              d.motion.url,
            ),
          "Select a library motion.",
        );
        await query(
          "UPDATE events SET stage='Live',motion=$1 WHERE id=$2",
          motion,
          event,
        );
        for (let i = 0; i < entries.length; i += 2)
          await query(
            "INSERT INTO fixtures(id,event,gov,opp) VALUES($1,$2,$3,$4)",
            crypto.randomUUID(),
            event,
            entries[i].uid,
            entries[i + 1].uid,
          );
        await sendPush(
          rows,
          query,
          entries.map((x: any) => String(x.uid)),
          {
            title: `Tournament draw live: ${e.title}`,
            body: String(d.motion.title || "").slice(0, 200),
            url: "/tournaments?event=" + event,
            tag: "draw-" + event,
            kind: "tournament",
          },
        );
        break;
      }
      case "link":
        check(
          (/^(\?room=[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|#opponent-[0-9a-f]{48})$/i.test(
            String(d.link || ""),
          )) &&
            (
              await query(
                "UPDATE fixtures SET invite=$1,expires=$2 WHERE gov=$3 AND id=$4 AND winner IS NULL",
                d.link,
                Date.now() + 14400000,
                uid,
                d.fixture,
              )
            ).rowCount,
          "Only Government can host this match.",
        );
        break;
      case "winner":
        check(
          (
            await query(
              "UPDATE fixtures SET winner=$1,invite=NULL WHERE id=$2 AND $1 IN (gov,opp) AND event IN (SELECT id FROM events WHERE stage='Live')",
              d.uid,
              d.fixture,
            )
          ).rowCount,
          "Select a valid winner.",
        );
        break;
      case "finish":
        check(
          (
            await query(
              "UPDATE events SET stage='Completed' WHERE id=$1 AND stage='Live' AND NOT EXISTS(SELECT 1 FROM fixtures WHERE event=$1 AND winner IS NULL)",
              event,
            )
          ).rowCount,
          "Record all winners first.",
        );
        break;
      case "cancel":
        await query(
          "UPDATE events SET stage='Cancelled' WHERE id=$1 AND stage='Registration'",
          event,
        );
        break;
      default:
        check(false, "Action unavailable.", 403);
    }
  }
  const member =
    op === "profile" || op === "removeAvatar" || op === "availability"
      ? await user(db, req)
      : me;
  if (!member)
    return reply({
      me: null,
      people: [],
      fellows: [],
      announcements: [],
      myRecord: null,
      events: [],
      entries: [],
      fixtures: [],
    });
  const extraMe = (
    await rows(
      `SELECT availability,
              profile_completed,
              tour_completed,
              (SELECT count(*)::int FROM follows WHERE following_uid=$1) AS followers_count,
              (SELECT count(*)::int FROM follows WHERE follower_uid=$1) AS following_count,
              (SELECT count(*)::int FROM notifications WHERE uid=$1 AND NOT seen) AS unread_notifications
       FROM members WHERE uid=$1`,
      member.uid,
    )
  )[0];
  const enrichedMe = {
    ...member,
    availability: Array.isArray(extraMe?.availability)
      ? extraMe.availability
      : [],
    profile_completed:
      Boolean(extraMe?.profile_completed) ||
      (Boolean(member.club?.trim()) &&
        Boolean(member.bio?.trim()) &&
        Boolean(member.email?.trim())),
    tour_completed: Boolean(extraMe?.tour_completed),
    followers_count: Number(extraMe?.followers_count || 0),
    following_count: Number(extraMe?.following_count || 0),
    unread_notifications: Number(extraMe?.unread_notifications || 0),
  };
  const people =
    root && d.directory
      ? await rows(
          `SELECT uid,display,handle,email,club,bio,preferred,role,(m.avatar IS NOT NULL) AS has_avatar,avatar_v,(reset_requested IS NOT NULL) AS reset_requested,created,last_login,logins,EXISTS(SELECT 1 FROM tokens t WHERE t.uid=m.uid AND t.expires>now() AND t.seen>now()-interval '5 minutes') AS online,(SELECT count(*)::int FROM rounds r WHERE r.owner=m.uid) AS hosted FROM members m ORDER BY created DESC`,
        )
      : [];
  const fellows =
    d.directory || d.community
      ? await rows(
          `SELECT m.uid,m.display,m.handle,m.club,m.bio,m.preferred,m.role,m.availability,
                  (m.avatar IS NOT NULL) AS has_avatar,m.avatar_v,
                  EXISTS(SELECT 1 FROM tokens t WHERE t.uid=m.uid AND t.expires>now() AND t.seen>now()-interval '5 minutes') AS online,
                  (SELECT count(*)::int FROM follows f WHERE f.following_uid=m.uid) AS followers_count,
                  (SELECT count(*)::int FROM follows f WHERE f.follower_uid=m.uid) AS following_count,
                  (SELECT count(*)::int FROM rounds r WHERE r.judge_uid=m.uid OR r.participants ? m.uid OR r.owner=m.uid) AS sessions_count,
                  (SELECT count(*)::int FROM rounds r WHERE r.judge_uid=m.uid) AS judged_count,
                  EXISTS(SELECT 1 FROM follows f WHERE f.follower_uid=$1 AND f.following_uid=m.uid) AS is_following
           FROM members m
           WHERE m.uid<>$1
           ORDER BY online DESC, followers_count DESC, m.display ASC`,
          member.uid,
        )
      : [];
  const myRecord =
    d.directory || d.community
      ? await computeDebateRecord(rows, member.uid, member.display)
      : null;
  const announcements =
    admin && (d.directory || d.community)
      ? await rows(
          `SELECT sub.id, sub.title, sub.body, sub.created, sub.recipients,
                  sub.actor_uid, sub.actor_display, sub.actor_role
           FROM (
             SELECT min(n.id) AS id,
                    n.actor_uid,
                    n.title,
                    n.body,
                    max(n.created) AS created,
                    count(*)::int AS recipients,
                    coalesce(m.display, 'IUBDC') AS actor_display,
                    coalesce(m.role, 'admin') AS actor_role
             FROM notifications n
             LEFT JOIN members m ON m.uid=n.actor_uid
             WHERE n.kind='announcement'
             GROUP BY n.actor_uid, n.title, n.body, date_trunc('minute', n.created), m.display, m.role
           ) sub
           ORDER BY sub.created DESC
           LIMIT 6`,
        )
      : [];

  const wantTournaments = d.tournaments !== false;
  return reply({
    me: enrichedMe,
    pushPublicKey: pushPublicKey(),
    people,
    fellows,
    announcements,
    myRecord,
    events: wantTournaments
      ? (await rows("SELECT * FROM events ORDER BY starts DESC")).map((e) => ({
          ...e,
          starts: Number(e.starts),
        }))
      : [],
    entries: wantTournaments
      ? await rows(
          "SELECT event,entries.uid,team,coalesce(display,'Former member') AS display FROM entries LEFT JOIN members ON members.uid=entries.uid",
        )
      : [],
    fixtures: wantTournaments
      ? await rows(
          "SELECT id,event,gov,opp,winner,CASE WHEN opp=$1 AND expires>$2 THEN invite END AS invite FROM fixtures",
          uid || null,
          Date.now(),
        )
      : [],
  });
}
