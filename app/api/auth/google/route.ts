import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

function safeNext(raw: string | null): string {
  if (!raw) return "/profile";
  if (raw === "setup") return "/setup";
  return /^\/(setup|motions|tournaments|sessions|history|room|profile)(\?[^#]*)?$/.test(
    raw,
  )
    ? raw
    : "/profile";
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const next = safeNext(url.searchParams.get("next"));
  const mode = url.searchParams.get("mode") === "join" ? "join" : "";
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const origin = (process.env.NEXT_PUBLIC_SITE_URL || url.origin)
    .trim()
    .replace(/\/+$/, "");

  if (!clientId || !clientSecret) {
    const errUrl = new URL("/profile", origin);
    if (mode) errUrl.searchParams.set("mode", mode);
    errUrl.searchParams.set("googleError", "not_configured");
    return NextResponse.redirect(errUrl);
  }

  const state = randomBytes(24).toString("hex");
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", `${origin}/api/auth/google/callback`);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("prompt", "select_account");
  authUrl.searchParams.set("state", state);

  const res = NextResponse.redirect(authUrl.toString());
  const secure =
    process.env.VERCEL || req.url.startsWith("https:") ? "; Secure" : "";
  res.headers.append(
    "set-cookie",
    `iubdc_google_state=${state}|${encodeURIComponent(next)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure}`,
  );
  return res;
}
