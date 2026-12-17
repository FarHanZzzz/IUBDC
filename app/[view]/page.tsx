import Portal from "../Portal";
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
