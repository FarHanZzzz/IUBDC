import type { CatalogueMotion } from "./debate";
export const themes = [
  "Politics",
  "International Relations",
  "Law",
  "Economics",
];
export const count = (n: number) => n.toLocaleString("en-US");
export const helloURL = (slug: string) =>
  slug === "archive"
    ? "https://hellomotions.org/"
    : "https://hellomotions.org/motions/" + encodeURIComponent(slug);
export const ddURL = (title: string) =>
  "https://debatedata.io/?dateFrom=1981&dateTo=2026&searchText=" +
  encodeURIComponent(title.slice(0, 100));
export const savedKey = "iubdc.bookmarks";
export const getSaved = (): string[] =>
  JSON.parse(localStorage.getItem(savedKey) || "[]");
export function toggleSaved(id: string) {
  const prev = getSaved();
  const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
  localStorage.setItem(savedKey, JSON.stringify(next));
  return next;
}
let loading: Promise<CatalogueMotion[]> | undefined;
export function loadLibrary(): Promise<CatalogueMotion[]> {
  if (!loading)
    loading = (async () => {
      const r = await fetch("/library/motions.bin");
      if (!r.ok || !r.body) throw Error("Could not load the library.");
      const list = (await new Response(
        r.body.pipeThrough(new DecompressionStream("gzip")),
      ).json()) as unknown[][];
      return list.map(
        ([
          id,
          title,
          event,
          year,
          style,
          tags,
          round,
          level,
          info,
          dd,
          hello,
          place,
          kind,
        ]: any[]) => ({
          id,
          title,
          event: event || "Tournament unlisted",
          year,
          style,
          tags,
          round: round || year,
          level,
          info,
          dd,
          hello,
          place,
          kind,
          topic: tags[0] || "General",
          url: hello ? helloURL(hello) : ddURL(title),
        }),
      );
    })().catch((e) => {
      loading = undefined;
      throw e;
    });
  return loading;
}
export function openSetup(
  selected?: CatalogueMotion,
  event?: { format: number; fixture: string },
) {
  if (selected) sessionStorage.setItem("choice", JSON.stringify(selected));
  if (event) sessionStorage.setItem("fixture", JSON.stringify(event));
  else sessionStorage.removeItem("fixture");
  location.assign("/setup");
}
