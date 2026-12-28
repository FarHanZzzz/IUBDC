import { NextResponse, type NextRequest } from "next/server";

const STATIC_PREFIXES = [
  "/api/",
  "/_next/",
  "/events/",
  "/achievements/",
  "/icons/",
  "/downloads/",
  "/library/",
  "/.well-known/",
];

const STATIC_EXACT = new Set([
  "/api",
  "/sw.js",
  "/manifest.webmanifest",
  "/robots.txt",
  "/sitemap.xml",
  "/favicon.svg",
  "/favicon.ico",
  "/apple-touch-icon.png",
  "/llms.txt",
]);

function isStaticOrApi(pathname: string) {
  if (STATIC_EXACT.has(pathname)) return true;
  if (STATIC_PREFIXES.some((p) => pathname.startsWith(p))) return true;
  // Any asset with a file extension (e.g., .webp, .png, .css, .js, .woff2, .apk)
  if (/\.[^/]+$/.test(pathname)) return true;
  return false;
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (isStaticOrApi(pathname)) {
    return NextResponse.next();
  }

  const secure =
    process.env.VERCEL === "1" || req.nextUrl.protocol === "https:";

  // Visiting Homepage: mark this browser session as having landed on Home
  if (pathname === "/") {
    const res = NextResponse.next();
    if (req.cookies.get("iubdc_landed")?.value !== "1") {
      res.cookies.set("iubdc_landed", "1", {
        path: "/",
        sameSite: "lax",
        secure,
      });
    }
    return res;
  }

  // Allow Next.js client-side SPA transitions triggered by clicking in-app links
  const isRscNavigation =
    req.headers.get("rsc") === "1" ||
    req.headers.has("next-router-state-tree") ||
    req.headers.has("next-router-prefetch");
  if (isRscNavigation) {
    return NextResponse.next();
  }

  // Allow one-shot return from Google OAuth callback
  if (req.cookies.get("iubdc_oauth")?.value === "1") {
    const res = NextResponse.next();
    res.cookies.set("iubdc_oauth", "", {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure,
      maxAge: 0,
    });
    res.cookies.set("iubdc_landed", "1", {
      path: "/",
      sameSite: "lax",
      secure,
    });
    return res;
  }

  // Detect direct URL bar typing ("none"), external entry ("cross-site"),
  // or first-time cold arrival without landing on the homepage first
  const fetchSite = (req.headers.get("sec-fetch-site") || "").toLowerCase();
  const referer = req.headers.get("referer") || "";
  const sameOriginReferer = referer.startsWith(req.nextUrl.origin);
  const hasLanded = req.cookies.get("iubdc_landed")?.value === "1";

  const isDirectOrExternalEntry =
    fetchSite === "none" ||
    fetchSite === "cross-site" ||
    (!hasLanded && !sameOriginReferer);

  if (isDirectOrExternalEntry) {
    const homeUrl = new URL("/", req.url);
    return NextResponse.redirect(homeUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
