import type { Metadata } from "next";
import Portal from "../Portal";
import { SITE_URL, OG_IMAGE } from "../seo";

const viewMeta: Record<string, { title: string; description: string; index: boolean }> = {
  motions: {
    title: "Debate Motion Library and Research Briefs",
    description:
      "Search 46,000+ real Asian and British Parliamentary debate motions and build grounded Government and Opposition research briefs with the IUB Debate Club.",
    index: true,
  },
  tournaments: { title: "Club Tournaments", description: "IUBDC club tournaments and official ballots for signed-in debaters.", index: false },
  sessions: { title: "Live Debate Sessions", description: "Live IUBDC parliamentary debate sessions for signed-in debaters.", index: false },
  debaters: { title: "Debater Community", description: "IUBDC debater community and practice availability for signed-in members.", index: false },
  profile: { title: "Member Profile", description: "Sign in to the IUB Debate Club platform.", index: false },
  setup: { title: "Debate Setup", description: "Set up an IUBDC parliamentary debate chamber.", index: false },
  room: { title: "Debate Room", description: "IUBDC live parliamentary debate room.", index: false },
  history: { title: "Round History", description: "IUBDC debate round history for signed-in debaters.", index: false },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ view: string }>;
}): Promise<Metadata> {
  const { view } = await params;
  const meta = viewMeta[view];
  if (!meta) return { robots: { index: false, follow: false } };
  const url = `${SITE_URL}/${view}`;
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: `/${view}` },
    robots: meta.index
      ? { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } }
      : { index: false, follow: false },
    openGraph: {
      type: "website",
      locale: "en_BD",
      url,
      siteName: "IUB Debate Club (IUBDC)",
      title: `${meta.title} | IUB Debate Club (IUBDC)`,
      description: meta.description,
      images: [OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: `${meta.title} | IUB Debate Club (IUBDC)`,
      description: meta.description,
      images: [OG_IMAGE.url],
    },
  };
}
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { hasSession } from "../api/db";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ view: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { view } = await params;
  if (
    ![
      "setup",
      "room",
      "history",
      "motions",
      "tournaments",
      "profile",
      "sessions",
      "debaters",
    ].includes(view)
  )
    notFound();
  if (view !== "profile" && view !== "motions") {
    const jar = await cookies();
    const ok = await hasSession(jar.get("iubdc_session")?.value).catch(
      () => false,
    );
    if (!ok) {
      const sp = await searchParams;
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(sp)) {
        if (typeof v === "string") qs.set(k, v);
      }
      const target = "/" + view + (qs.size ? "?" + qs.toString() : "");
      redirect("/profile?next=" + encodeURIComponent(target));
    }
  }
  return <Portal view={view} />;
}
