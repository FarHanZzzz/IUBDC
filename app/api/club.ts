import { type DB, user, reply, requireThat as check } from "./db";
const str = (v: unknown, n: number) =>
  typeof v === "string" ? v.trim().slice(0, n) : "";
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
    if (["role", "deleteMember", "deleteRound", "deleteEvent"].includes(op))
      check(root, "Only IUBDC can perform this action.", 403);
    if (
      [
        "create",
        "draw",
        "cancel",
        "winner",
        "finish",
        "editMember",
        "editEvent",
      ].includes(op)
    )
      check(admin, "Administrator access required.", 403);
    switch (op) {
      case "profile":
      case "editMember": {
        const name = str(d.name, 40);
        check(
          name && [0, 1, 2].includes(d.format),
          "Enter a name and select a format.",
        );
        const r = await query(
          "UPDATE members SET display=$1,club=$2,bio=$3,preferred=$4 WHERE uid=$5 AND (role!='super' OR uid=$6)",
          name,
          str(d.club, 80),
          str(d.bio, 240),
          d.format,
          op === "profile" ? uid : d.uid,
          uid,
        );
        check(r.rowCount, "Profile cannot be edited.", 403);
        break;
      }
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
        break;
      }
      case "link":
        check(
          /^#opponent-[0-9a-f]{48}$/.test(d.link) &&
            (
              await query(
                "UPDATE fixtures SET invite=$1,expires=$2 WHERE gov=$3 AND id=$4 AND winner IS NULL",
                d.link,
                Date.now() + 595000,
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
  const member = op === "profile" ? await user(db, req) : me;
  const people =
    admin && d.directory
      ? await rows(
          `SELECT uid,display,handle,club,bio,preferred,role,created,last_login,logins,EXISTS(SELECT 1 FROM tokens t WHERE t.uid=m.uid AND t.expires>now() AND t.seen>now()-interval '5 minutes') AS online,(SELECT count(*)::int FROM rounds r WHERE r.owner=m.uid) AS hosted FROM members m ORDER BY created DESC`,
        )
      : [];
  return reply({
    me: member || null,
    people,
    events: (await rows("SELECT * FROM events ORDER BY starts DESC")).map(
      (e) => ({ ...e, starts: Number(e.starts) }),
    ),
    entries: await rows(
      "SELECT event,entries.uid,team,coalesce(display,'Former member') AS display FROM entries LEFT JOIN members ON members.uid=entries.uid",
    ),
    fixtures: await rows(
      "SELECT id,event,gov,opp,winner,CASE WHEN opp=$1 AND expires>$2 THEN invite END AS invite FROM fixtures",
      uid || null,
      Date.now(),
    ),
  });
}
