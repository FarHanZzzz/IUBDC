import webpush from "web-push";

/**
 * Free Web Push (VAPID) delivery for IUBDC.
 * Works on Android Chrome / installed APK (TWA), desktop browsers, and
 * iPhone Home Screen apps (iOS 16.4+). No paid push service required.
 */

type Rows = (s: string, ...args: unknown[]) => Promise<any[]>;
type Query = (s: string, ...args: unknown[]) => Promise<{ rowCount: number | null }>;

let configured: boolean | null = null;

export function pushPublicKey(): string {
  return (process.env.VAPID_PUBLIC_KEY || "").trim();
}

function ensureConfigured(): boolean {
  if (configured !== null) return configured;
  const pub = pushPublicKey();
  const priv = (process.env.VAPID_PRIVATE_KEY || "").trim();
  if (!pub || !priv) {
    configured = false;
    return false;
  }
  try {
    webpush.setVapidDetails(
      (process.env.VAPID_SUBJECT || "mailto:iubdcofficial@gmail.com").trim(),
      pub,
      priv,
    );
    configured = true;
  } catch {
    configured = false;
  }
  return configured;
}

export type PushPayload = {
  title: string;
  body?: string;
  url?: string;
  tag?: string;
  kind?: string;
};

/**
 * Sends a phone/desktop push notification to every saved device of the given members.
 * Never throws: notification delivery must not break follows, announcements, or schedules.
 * Expired subscriptions (404/410) are pruned automatically.
 */
export async function sendPush(
  rows: Rows,
  query: Query,
  uids: string[],
  payload: PushPayload,
): Promise<number> {
  if (!uids.length || !ensureConfigured()) return 0;
  let subs: any[] = [];
  try {
    await query("SAVEPOINT iubdc_push_sp");
    subs = await rows(
      "SELECT endpoint,p256dh,auth FROM push_subs WHERE uid = ANY($1::text[]) LIMIT 2000",
      uids,
    );
    await query("RELEASE SAVEPOINT iubdc_push_sp");
  } catch {
    try {
      await query("ROLLBACK TO SAVEPOINT iubdc_push_sp");
    } catch {}
    return 0;
  }
  if (!subs.length) return 0;

  const body = JSON.stringify({
    title: payload.title.slice(0, 120),
    body: (payload.body || "").slice(0, 300),
    url: payload.url || "/",
    tag: payload.tag || payload.kind || "iubdc",
    kind: payload.kind || "alert",
  });

  const dead: string[] = [];
  let delivered = 0;
  const send = async (s: any) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        body,
        { TTL: 60 * 60 * 12, urgency: "high", timeout: 4000 },
      );
      delivered++;
    } catch (err: any) {
      const code = Number(err?.statusCode || 0);
      if (code === 404 || code === 410) dead.push(s.endpoint);
    }
  };

  // Small concurrency batches keep serverless execution short and polite to push services.
  for (let i = 0; i < subs.length; i += 25) {
    await Promise.all(subs.slice(i, i + 25).map(send));
  }
  if (dead.length) {
    try {
      await query("SAVEPOINT iubdc_push_prune_sp");
      await query("DELETE FROM push_subs WHERE endpoint = ANY($1::text[])", dead);
      await query("RELEASE SAVEPOINT iubdc_push_prune_sp");
    } catch {
      try {
        await query("ROLLBACK TO SAVEPOINT iubdc_push_prune_sp");
      } catch {}
    }
  }
  return delivered;
}
