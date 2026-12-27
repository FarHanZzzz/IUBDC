import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  createSessionForUser,
  derivePasswordHash,
  sessionCookieHeader,
  transaction,
} from "../../../db";

function clearStateCookie(req: Request) {
  const secure =
    process.env.VERCEL || req.url.startsWith("https:") ? "; Secure" : "";
  return `iubdc_google_state=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

function oauthReturnCookie(req: Request) {
  const secure =
    process.env.VERCEL || req.url.startsWith("https:") ? "; Secure" : "";
  return `iubdc_oauth=1; Path=/; HttpOnly; SameSite=Lax; Max-Age=60${secure}`;
}

function redirectError(req: Request, origin: string, code: string) {
  const res = NextResponse.redirect(
    new URL(`/profile?googleError=${encodeURIComponent(code)}`, origin),
  );
  res.headers.append("set-cookie", clearStateCookie(req));
  res.headers.append("set-cookie", oauthReturnCookie(req));
  return res;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = (process.env.NEXT_PUBLIC_SITE_URL || url.origin)
    .trim()
    .replace(/\/+$/, "");
  const errParam = url.searchParams.get("error");
  if (errParam) {
    return redirectError(req, origin, "cancelled");
  }

  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const cookieHeader = req.headers.get("cookie") || "";
  const rawMatch = cookieHeader.match(/(?:^|; *)iubdc_google_state=([^;]+)/)?.[1] || "";
  let rawStateCookie = "";
  try {
    rawStateCookie = decodeURIComponent(rawMatch);
  } catch {
    return redirectError(req, origin, "invalid_state");
  }
  const pipeIdx = rawStateCookie.indexOf("|");
  const expectedState =
    pipeIdx >= 0 ? rawStateCookie.slice(0, pipeIdx) : rawStateCookie;
  const rawNext = pipeIdx >= 0 ? rawStateCookie.slice(pipeIdx + 1) : "/profile";
  const nextPath =
    /^\/(setup|motions|tournaments|sessions|history|room|profile)(\?[^#]*)?$/.test(
      rawNext,
    )
      ? rawNext
      : "/profile";

  if (
    !code ||
    !state ||
    !expectedState ||
    state.length !== expectedState.length ||
    !timingSafeEqual(Buffer.from(state), Buffer.from(expectedState))
  ) {
    return redirectError(req, origin, "invalid_state");
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return redirectError(req, origin, "not_configured");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) {
      const detail = await tokenRes.text().catch(() => "");
      console.error("Google OAuth error: token exchange failed", tokenRes.status, detail.slice(0, 300));
      return redirectError(req, origin, "token_exchange");
    }
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      console.error("Google OAuth error: missing access_token");
      return redirectError(req, origin, "token_exchange");
    }

    const userRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { authorization: `Bearer ${tokenData.access_token}` },
      },
    );
    if (!userRes.ok) {
      console.error("Google OAuth error: userinfo failed", userRes.status);
      return redirectError(req, origin, "userinfo_failed");
    }
    const info = (await userRes.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
    };
    const email = String(info.email || "")
      .trim()
      .toLowerCase();
    if (!info.email_verified || !email.includes("@") || email.length > 120) {
      return redirectError(req, origin, "unverified_email");
    }

    const sessionId = await transaction(async (db) => {
      const existing = (
        await db.query("SELECT uid FROM members WHERE lower(email)=$1", [email])
      ).rows[0];
      let uid = existing?.uid as string | undefined;

      if (!uid) {
        let base = email
          .split("@")[0]
          .replace(/[^a-z0-9_]/g, "")
          .slice(0, 22);
        if (base.length < 3) base = ("debater" + base).slice(0, 22);
        if (base === "iubdc") base = "debater_iubdc";
        const display =
          String(info.name || base)
            .trim()
            .slice(0, 40) || base;
        const pwHash = await derivePasswordHash(
          randomBytes(32).toString("hex"),
        );

        for (let attempt = 0; attempt < 5; attempt++) {
          const candidateHandle =
            attempt === 0 ? base : `${base.slice(0, 18)}${randomInt(1000, 9999)}`;
          const newUid = crypto.randomUUID();
          const ins = await db.query(
            "INSERT INTO members(uid,handle,display,email,password_hash) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
            [newUid, candidateHandle, display, email, pwHash],
          );
          if (ins.rowCount) {
            uid = newUid;
            break;
          }
        }
        if (!uid) {
          const raced = (
            await db.query("SELECT uid FROM members WHERE lower(email)=$1", [email])
          ).rows[0];
          uid = raced?.uid as string | undefined;
        }
        if (!uid) {
          throw Error("Could not allocate username for Google account.");
        }
      }

      return createSessionForUser(db, uid);
    });

    const res = NextResponse.redirect(new URL(nextPath, origin));
    res.headers.append("set-cookie", clearStateCookie(req));
    res.headers.append("set-cookie", oauthReturnCookie(req));
    res.headers.append("set-cookie", sessionCookieHeader(req, sessionId));
    return res;
  } catch (err) {
    console.error("Google OAuth error:", err instanceof Error ? err.message : err);
    return redirectError(req, origin, "oauth_failed");
  }
}
