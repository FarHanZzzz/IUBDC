"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Gavel,
  Globe,
  History,
  Landmark,
  Mic,
  Printer,
  RefreshCw,
  Scale,
  Search,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  UserRound,
} from "lucide-react";
import { api } from "./media";
import { playClick, playBookmark, playSuccess } from "./sounds";
import { openSetup } from "./library";
import type { CatalogueMotion } from "./debate";
import type {
  BriefArchiveMotion,
  BriefArgument,
  BriefSource,
  MotionBrief,
} from "./api/brief";

type TabId =
  | "overview"
  | "history"
  | "figures"
  | "gov"
  | "opp"
  | "clashes"
  | "sources";

const STOP_WORDS = new Set([
  "this",
  "house",
  "would",
  "believes",
  "that",
  "regrets",
  "supports",
  "prefers",
  "opposes",
  "the",
  "and",
  "for",
  "with",
  "from",
  "into",
  "over",
  "more",
  "than",
  "good",
  "harm",
  "should",
  "will",
  "have",
  "has",
  "are",
  "was",
  "were",
  "been",
  "being",
  "thw",
  "thbt",
  "thr",
  "ths",
  "thp",
  "tho",
  "world",
  "global",
  "state",
  "states",
  "public",
  "people",
  "policy",
  "system",
  "modern",
  "country",
  "countries",
  "nation",
  "nations",
  "society",
  "government",
  "governments",
  "single",
  "using",
  "used",
  "make",
  "made",
  "allow",
  "require",
  "must",
  "only",
  "their",
  "they",
  "them",
  "there",
  "where",
  "which",
  "about",
  "other",
  "between",
  "against",
  "under",
  "after",
  "before",
  "within",
  "without",
  "because",
  "rather",
  "instead",
  "great",
  "greater",
  "most",
  "many",
  "some",
  "such",
  "when",
  "what",
  "whom",
  "whose",
]);

function trimAtWord(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  const safe = lastSpace > max * 0.65 ? cut.slice(0, lastSpace) : cut;
  return safe.replace(/[,;:\-–—]+$/, "").trim() + "…";
}

function tokenizeTopic(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/[\s-]+/)
        .map((w) => (w.length > 5 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
        .filter((w) => w.length >= 4 && !STOP_WORDS.has(w)),
    ),
  );
}

function findRelatedArchive(
  motion: string,
  archive: CatalogueMotion[],
): BriefArchiveMotion[] {
  const queryTokens = tokenizeTopic(motion);
  if (!queryTokens.length || !archive.length) return [];

  const normMotion = motion.trim().toLowerCase();
  // Estimate token rarity across the archive so specific topic words outrank generic ones
  const df = new Map<string, number>();
  for (const w of queryTokens) df.set(w, 0);
  const sampleStep = Math.max(1, Math.floor(archive.length / 4000));
  let sampled = 0;
  for (let i = 0; i < archive.length; i += sampleStep) {
    sampled++;
    const lower = archive[i].title.toLowerCase();
    for (const w of queryTokens) {
      if (lower.includes(w)) df.set(w, (df.get(w) || 0) + 1);
    }
  }
  const weights = new Map<string, number>();
  for (const w of queryTokens) {
    const freq = (df.get(w) || 0) + 1;
    weights.set(w, Math.log((sampled + 2) / freq) + (w.length >= 7 ? 0.6 : 0));
  }

  const minTitleMatches = queryTokens.length >= 2 ? 2 : 1;
  const scored: { score: number; titleHits: number; m: CatalogueMotion }[] = [];

  for (const m of archive) {
    const titleLower = m.title.toLowerCase();
    if (titleLower === normMotion) continue;
    const titleSet = new Set(tokenizeTopic(m.title));
    const infoSet = m.info ? new Set(tokenizeTopic(m.info)) : null;

    let titleHits = 0;
    let score = 0;
    for (const w of queryTokens) {
      const wt = weights.get(w) || 1;
      if (titleSet.has(w)) {
        titleHits++;
        score += wt * 3;
      } else if (infoSet?.has(w)) {
        score += wt * 0.8;
      }
    }
    const passesSingleRare =
      titleHits === 1 &&
      queryTokens.some((w) => titleSet.has(w) && (weights.get(w) || 0) >= 4.2);
    if (titleHits >= minTitleMatches || passesSingleRare) {
      if (m.info) score += 0.4;
      scored.push({ score, titleHits, m });
    }
  }

  scored.sort(
    (a, b) =>
      b.titleHits - a.titleHits ||
      b.score - a.score ||
      Number(b.m.year || 0) - Number(a.m.year || 0),
  );
  return scored.slice(0, 5).map(({ m }) => ({
    title: m.title,
    event: m.event,
    year: m.year,
    info: trimAtWord(m.info || "", 380),
    url: m.url,
  }));
}

function relativeTime(iso?: string): string {
  if (!iso) return "";
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 60000) return "just now";
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function briefToPlainText(brief: MotionBrief): string {
  const lines: string[] = [
    `IUBDC MOTION RESEARCH BRIEF`,
    `Motion: ${brief.motion}`,
    `Format: ${brief.formatLabel} | Type: ${brief.motionType.toUpperCase()} | Lens: ${brief.lens === "bangladesh" ? "Bangladesh & South Asia" : "Global"}`,
    "",
  ];
  if (brief.info) lines.push(`Info Slide: ${brief.info}`, "");
  lines.push("== OVERVIEW ==");
  if (brief.overview.statusQuo) lines.push(`Status Quo: ${brief.overview.statusQuo}`);
  if (brief.overview.govBurden) lines.push(`Gov Burden: ${brief.overview.govBurden}`);
  if (brief.overview.oppBurden) lines.push(`Opp Burden: ${brief.overview.oppBurden}`);
  if (brief.overview.policyModel) lines.push(`Policy Model: ${brief.overview.policyModel}`);
  if (brief.overview.counterfactual) lines.push(`Counterfactual: ${brief.overview.counterfactual}`);
  if (brief.overview.actorInterests) lines.push(`Actor Interests: ${brief.overview.actorInterests}`);
  if (brief.overview.definitions.length) {
    lines.push("Definitions:");
    brief.overview.definitions.forEach((d) => lines.push(`- ${d.term}: ${d.meaning}`));
  }
  if (brief.history.length) {
    lines.push("", "== HISTORICAL BACKGROUND ==");
    brief.history.forEach((h) =>
      lines.push(
        `- [${h.date}${h.place ? ", " + h.place : ""}] ${h.event} — ${h.relevance} (${h.sourceIds.join(", ")})`,
      ),
    );
  }
  if (brief.figures.length) {
    lines.push("", "== KEY HUMAN FIGURES ==");
    brief.figures.forEach((f) =>
      lines.push(
        `- ${f.name} (${f.roleEra}) [${f.side}]: ${f.actionOrStance} | Relevance: ${f.relevance} (${f.sourceId})`,
      ),
    );
  }
  const dumpCase = (label: string, args: BriefArgument[]) => {
    lines.push("", `== ${label} ==`);
    args.forEach((a, i) => {
      lines.push(`${i + 1}. ${a.claim} [${a.evidenceType.toUpperCase()}${a.sourceIds.length ? " " + a.sourceIds.join(",") : ""}]`);
      a.mechanism.forEach((step, si) => lines.push(`   ${si + 1}) ${step}`));
      if (a.proof) lines.push(`   Proof: ${a.proof}`);
      if (a.impact) lines.push(`   Impact: ${a.impact}`);
      if (a.rebuttal) lines.push(`   Likely rebuttal: ${a.rebuttal}`);
      if (a.response) lines.push(`   Response: ${a.response}`);
    });
  };
  dumpCase("GOVERNMENT CASE", brief.govCase);
  dumpCase("OPPOSITION CASE", brief.oppCase);
  if (brief.clashes.length) {
    lines.push("", "== DECISIVE CLASHES ==");
    brief.clashes.forEach((c, i) =>
      lines.push(
        `${i + 1}. ${c.title}\n   Gov: ${c.govPosition}\n   Opp: ${c.oppPosition}\n   Weighing: ${c.weighing}`,
      ),
    );
  }
  if (brief.sources.length) {
    lines.push("", "== VERIFIED SOURCES ==");
    brief.sources.forEach((s) => lines.push(`[${s.id}] ${s.title} — ${s.url}`));
  }
  lines.push("", "Note: Check linked sources before quoting figures or dates in a round.");
  return lines.join("\n");
}

function SourceChips({
  ids,
  sourceMap,
}: {
  ids: string[];
  sourceMap: Map<string, BriefSource>;
}) {
  if (!ids.length) return null;
  return (
    <div className="briefChips">
      {ids.map((id) => {
        const src = sourceMap.get(id);
        if (!src) return null;
        return (
          <a
            key={id}
            className="briefChip"
            href={src.url}
            target="_blank"
            rel="noopener noreferrer"
            title={src.title}
          >
            <span>[{id}]</span>
            {src.title}
            <ExternalLink size={12} />
          </a>
        );
      })}
    </div>
  );
}

function ArgumentCards({
  side,
  args,
  sourceMap,
}: {
  side: "Gov" | "Opp";
  args: BriefArgument[];
  sourceMap: Map<string, BriefSource>;
}) {
  return (
    <div className="briefArgs">
      {args.map((a, idx) => (
        <article
          key={idx}
          className={"briefArgCard " + (side === "Gov" ? "isGov" : "isOpp")}
        >
          <div className="row spread briefArgHead">
            <span className="briefArgIndex">
              {side === "Gov" ? "Government" : "Opposition"} · Argument {idx + 1}
            </span>
            <span
              className={
                "briefEvTag " +
                (a.evidenceType === "sourced" ? "sourced" : "analysis")
              }
            >
              {a.evidenceType === "sourced" ? "Sourced" : "Analysis"}
            </span>
          </div>
          <h3>{a.claim}</h3>
          <div className="briefBlock">
            <small>Mechanism</small>
            <ol>
              {a.mechanism.map((step, si) => (
                <li key={si}>{step}</li>
              ))}
            </ol>
          </div>
          {a.proof && (
            <div className="briefBlock">
              <small>Historical proof &amp; context</small>
              <p>{a.proof}</p>
              <SourceChips ids={a.sourceIds} sourceMap={sourceMap} />
            </div>
          )}
          <div className="briefSplit">
            {a.impact && (
              <div className="briefBlock">
                <small>Impact &amp; weighing</small>
                <p>{a.impact}</p>
              </div>
            )}
            {a.rebuttal && (
              <div className="briefBlock">
                <small>Likely rebuttal</small>
                <p>{a.rebuttal}</p>
              </div>
            )}
            {a.response && (
              <div className="briefBlock">
                <small>Pre-emption &amp; defense</small>
                <p>{a.response}</p>
              </div>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

export function BriefStudio({
  archive,
  canRefresh,
  signedIn = true,
  seed,
  onPickMotion,
}: {
  archive: CatalogueMotion[];
  canRefresh: boolean;
  signedIn?: boolean;
  seed?: { motion: string; info?: string; format?: number; auto?: boolean; seq: number };
  onPickMotion?: (m: BriefArchiveMotion) => void;
}) {
  const [motion, setMotion] = useState(seed?.motion || "");
  const [info, setInfo] = useState(seed?.info || "");
  const [showInfo, setShowInfo] = useState(!!seed?.info);
  const [format, setFormat] = useState<number>(seed?.format ?? 1);
  const [lens, setLens] = useState<"global" | "bangladesh">("global");
  const [busy, setBusy] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    brief: MotionBrief;
    cached: boolean;
    created: string;
    key: string;
    quota?: { dailyLimit: number; used: number };
  }>();
  const [tab, setTab] = useState<TabId>("overview");
  const [copied, setCopied] = useState(false);
  const [vote, setVote] = useState<1 | -1 | 0>(0);
  const [note, setNote] = useState("");
  const [fbSaved, setFbSaved] = useState(false);
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [readyNotice, setReadyNotice] = useState("");
  const lastSeq = useRef(-1);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api("")
      .then((cfg) => setAiReady(!!cfg.briefReady))
      .catch(() => setAiReady(false));
  }, []);

  const steps = [
    "Reading motion, framing & burdens…",
    "Fetching Wikipedia history & verifying key figures on Wikidata…",
    "Writing Gov & Opp mechanisms with verified sources…",
  ];

  useEffect(() => {
    if (!busy) return;
    setStepIdx(0);
    const t1 = window.setTimeout(() => setStepIdx(1), 2200);
    const t2 = window.setTimeout(() => setStepIdx(2), 6200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [busy]);

  async function runBrief(
    mText: string,
    iText: string,
    fmt: number,
    ln: "global" | "bangladesh",
    refresh = false,
  ) {
    const clean = mText.trim();
    if (clean.length < 3) {
      setError("Enter a debate motion first (at least 3 characters).");
      return;
    }
    setBusy(true);
    setError("");
    setVote(0);
    setNote("");
    setFbSaved(false);
    try {
      const related = findRelatedArchive(clean, archive);
      const res = await api("brief", {
        motion: clean,
        info: iText.trim(),
        format: fmt,
        lens: ln,
        related,
        refresh,
      });
      setResult(res);
      setTab("overview");
      setReadyNotice(
        `Research brief ready below for “${res.brief.motion}”${res.cached ? " (loaded instantly from cache · 0 quota used)." : "."}`,
      );
      playSuccess();
      window.setTimeout(() => {
        sheetRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not generate research brief.",
      );
    } finally {
      setBusy(false);
    }
  }

  const appliedSeedRef = useRef(-1);
  useEffect(() => {
    if (!seed) return;
    if (seed.seq !== appliedSeedRef.current) {
      appliedSeedRef.current = seed.seq;
      setMotion(seed.motion);
      setInfo(seed.info || "");
      setShowInfo(!!seed.info);
      if (seed.format === 0 || seed.format === 1 || seed.format === 2) {
        setFormat(seed.format);
      }
    }
    if (
      seed.auto &&
      seed.seq !== lastSeq.current &&
      aiReady === true &&
      seed.motion.trim().length >= 3
    ) {
      lastSeq.current = seed.seq;
      void runBrief(
        seed.motion,
        seed.info || "",
        seed.format ?? format,
        lens,
        false,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, aiReady]);

  const sourceMap = useMemo(() => {
    const map = new Map<string, BriefSource>();
    result?.brief.sources.forEach((s) => map.set(s.id, s));
    return map;
  }, [result]);

  async function submitFeedback(v: 1 | -1) {
    if (!result) return;
    setVote(v);
    setFbSaved(false);
    try {
      await api("briefFeedback", { key: result.key, vote: v, note });
      setFbSaved(true);
    } catch {}
  }

  const brief = result?.brief;

  return (
    <section className="briefStudio" aria-label="Motion Research Brief">
      <form
        className="panel briefForm"
        onSubmit={(e) => {
          e.preventDefault();
          void runBrief(motion, info, format, lens, false);
        }}
      >
        <div className="briefFormHead">
          <div>
            <span className="briefKicker">
              <Sparkles size={14} />{" "}
              {aiReady === false
                ? "AI Research Brief · Coming soon"
                : "Grounded Research Brief"}
            </span>
            <h2>Build a sourced debate brief</h2>
            <p>
              Paste any tournament motion. The studio verifies country history
              and real human figures on Wikipedia &amp; Wikidata, pulls related
              motions from the archive, and builds structured Gov &amp; Opp
              cases.
            </p>
          </div>
        </div>

        {aiReady === false && (
          <div className="briefComingSoon" role="status">
            <strong>Coming soon</strong> — AI Motion Research Brief is built and
            ready, and will unlock once AI integration is connected.
          </div>
        )}

        <label className="briefField">
          <span>Debate motion</span>
          <input
            value={motion}
            onChange={(e) => setMotion(e.target.value)}
            maxLength={300}
            required
            placeholder="e.g. THR the partition of Bengal in 1947"
          />
        </label>

        <div className="briefOptions">
          <label className="briefField">
            <span>Debate format</span>
            <select
              value={format}
              onChange={(e) => setFormat(Number(e.target.value))}
            >
              <option value={0}>Quick Duel (2 args/side)</option>
              <option value={1}>Asian Parliamentary (3 args + Reply)</option>
              <option value={2}>British Parliamentary (Opening + Extensions)</option>
            </select>
          </label>

          <label className="briefField">
            <span>Regional lens</span>
            <select
              value={lens}
              onChange={(e) =>
                setLens(e.target.value === "bangladesh" ? "bangladesh" : "global")
              }
            >
              <option value="global">Global tournament lens</option>
              <option value="bangladesh">Bangladesh &amp; South Asia lens</option>
            </select>
          </label>
        </div>

        <div className="briefFormActions">
          <button
            type="button"
            className="plain"
            onClick={() => setShowInfo((v) => !v)}
          >
            {showInfo ? "Hide info slide" : "+ Add optional info slide"}
          </button>
          <button
            className="greenBtn"
            type="submit"
            disabled={busy || aiReady === false}
          >
            <Search size={16} />
            {aiReady === false
              ? "Coming soon"
              : busy
                ? "Building brief…"
                : "Build research brief"}
          </button>
        </div>

        <div className="briefQuotaPreInfo" role="note">
          <span>
            <strong>Free quota:</strong>{" "}
            {canRefresh ? "10" : signedIn ? "5" : "3"} new briefs/day · Cached
            briefs cost <strong>0 quota</strong> · Typical wait:{" "}
            <strong>~10–20s</strong>
          </span>
        </div>

        {showInfo && (
          <label className="briefField">
            <span>Info slide (optional)</span>
            <textarea
              value={info}
              onChange={(e) => setInfo(e.target.value)}
              maxLength={1500}
              rows={3}
              placeholder="Paste any background context given by the adjudication core…"
            />
          </label>
        )}

        {busy && (
          <div className="briefProgress" role="status" aria-live="polite">
            <span className="briefSpinner" aria-hidden="true" />
            <span>{steps[stepIdx]}</span>
          </div>
        )}

        {!busy && readyNotice && brief && (
          <div className="briefReadyBanner" role="status" aria-live="polite">
            <Check size={15} />
            <span>{readyNotice}</span>
          </div>
        )}

        {error && (
          <p className="briefError" role="alert">
            {error}
          </p>
        )}
      </form>

      {brief && (
        <div ref={sheetRef} className="briefSheet panel">
          <header className="briefSheetHead">
            <div className="briefMetaRow">
              <span className="briefPill">{brief.motionType}</span>
              <span className="briefPill subtle">{brief.formatLabel}</span>
              {brief.lens === "bangladesh" && (
                <span className="briefPill warm">Bangladesh &amp; South Asia</span>
              )}
              {result?.created && (
                <span className="briefStamp">
                  {result.cached
                    ? "Cached (Free · 0 quota) · "
                    : result.quota
                      ? `Free quota ${result.quota.used}/${result.quota.dailyLimit} today · `
                      : "Prepared "}
                  {relativeTime(result.created)}
                </span>
              )}
            </div>
            <h2>{brief.motion}</h2>
            {brief.info && <p className="briefInfoSlide">{brief.info}</p>}
            {brief.notice && <p className="briefNotice">{brief.notice}</p>}
            <div className="briefToolbar">
              <button
                type="button"
                className="gold"
                onClick={() => {
                  const matched = archive.find(
                    (m) => m.title.toLowerCase() === brief.motion.toLowerCase(),
                  );
                  const targetMotion = matched || {
                    id: "brief-" + (result?.key || "").slice(0, 12),
                    title: brief.motion,
                    event: "Research Brief",
                    topic: brief.motionType,
                    year: String(new Date().getFullYear()),
                    style: brief.formatLabel,
                    tags: [brief.motionType],
                    round: "Prep",
                    level: "Club",
                    info: brief.info,
                    dd: "",
                    hello: "",
                    place: "",
                    kind: brief.motionType,
                    url: "https://hellomotions.org/",
                  };
                  if (!signedIn) {
                    sessionStorage.setItem("choice", JSON.stringify(targetMotion));
                    location.assign("/profile?next=%2Fsetup");
                    return;
                  }
                  openSetup(targetMotion);
                }}
              >
                <Mic size={16} />
                {signedIn ? "Debate this motion" : "Sign in to debate"}
              </button>
              <button
                type="button"
                onClick={() => {
                  playBookmark();
                  void navigator.clipboard
                    ?.writeText(briefToPlainText(brief))
                    .then(() => {
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 2000);
                    });
                }}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? "Copied" : "Copy prep sheet"}
              </button>
              <button type="button" onClick={() => window.print()}>
                <Printer size={16} />
                Print / PDF
              </button>
              {canRefresh && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runBrief(motion, info, format, lens, true)}
                >
                  <RefreshCw size={16} />
                  Refresh brief
                </button>
              )}
            </div>
          </header>

          <div className="briefTabs" role="tablist" aria-label="Brief sections">
            {(
              [
                ["overview", "Overview", BookOpen],
                ["history", `History (${brief.history.length})`, History],
                ["figures", `Key Figures (${brief.figures.length})`, UserRound],
                ["gov", `Government (${brief.govCase.length})`, Landmark],
                ["opp", `Opposition (${brief.oppCase.length})`, Scale],
                ["clashes", `Clashes (${brief.clashes.length})`, Gavel],
                ["sources", `Sources (${brief.sources.length})`, Globe],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={tab === id ? "active" : ""}
                onClick={() => {
                  playClick();
                  setTab(id);
                }}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>

          <div className="briefBody">
            <section
              className={"briefSection" + (tab === "overview" ? " shown" : "")}
            >
              <h3 className="briefPrintHeading">Overview &amp; Framing</h3>
              <div className="briefOverviewGrid">
                <div className="briefCard">
                  <small>Status quo</small>
                  <p>{brief.overview.statusQuo}</p>
                </div>
                <div className="briefCard">
                  <small>Government burden</small>
                  <p>{brief.overview.govBurden}</p>
                </div>
                <div className="briefCard">
                  <small>Opposition burden</small>
                  <p>{brief.overview.oppBurden}</p>
                </div>
                {brief.overview.policyModel && (
                  <div className="briefCard accent">
                    <small>Suggested policy model</small>
                    <p>{brief.overview.policyModel}</p>
                  </div>
                )}
                {brief.overview.counterfactual && (
                  <div className="briefCard accent">
                    <small>Counterfactual world</small>
                    <p>{brief.overview.counterfactual}</p>
                  </div>
                )}
                {brief.overview.actorInterests && (
                  <div className="briefCard accent">
                    <small>Actor perspective &amp; interests</small>
                    <p>{brief.overview.actorInterests}</p>
                  </div>
                )}
              </div>
              {brief.overview.definitions.length > 0 && (
                <div className="briefDefs">
                  <h4>Key definitions</h4>
                  <dl>
                    {brief.overview.definitions.map((d, i) => (
                      <div key={i}>
                        <dt>{d.term}</dt>
                        <dd>{d.meaning}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </section>

            <section
              className={"briefSection" + (tab === "history" ? " shown" : "")}
            >
              <h3 className="briefPrintHeading">Historical Background</h3>
              {brief.history.length ? (
                <div className="briefTimeline">
                  {brief.history.map((h, i) => (
                    <article key={i} className="briefTimeItem">
                      <div className="briefTimeBadge">
                        <strong>{h.date || "Historical"}</strong>
                        {h.place && <span>{h.place}</span>}
                      </div>
                      <div className="briefTimeCopy">
                        <h4>{h.event}</h4>
                        <p>{h.relevance}</p>
                        <SourceChips ids={h.sourceIds} sourceMap={sourceMap} />
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="briefEmpty">
                  No verified Wikipedia historical timeline entries matched this
                  motion. See Government and Opposition tabs for logical
                  analysis.
                </p>
              )}
            </section>

            <section
              className={"briefSection" + (tab === "figures" ? " shown" : "")}
            >
              <h3 className="briefPrintHeading">Verified Key Human Figures</h3>
              {brief.figures.length ? (
                <div className="briefFigureGrid">
                  {brief.figures.map((f, i) => (
                    <article key={i} className="briefFigureCard">
                      <div className="row spread">
                        <h4>{f.name}</h4>
                        <span className={"briefSideTag " + f.side.toLowerCase()}>
                          {f.side}
                        </span>
                      </div>
                      <small className="briefRoleEra">{f.roleEra}</small>
                      <p>{f.actionOrStance}</p>
                      <p className="briefRel">{f.relevance}</p>
                      <SourceChips ids={[f.sourceId]} sourceMap={sourceMap} />
                    </article>
                  ))}
                </div>
              ) : (
                <p className="briefEmpty">
                  No specific human figures passed Wikipedia &amp; Wikidata
                  verification for this motion.
                </p>
              )}
            </section>

            <section
              className={"briefSection" + (tab === "gov" ? " shown" : "")}
            >
              <h3 className="briefPrintHeading">Government Case</h3>
              <ArgumentCards
                side="Gov"
                args={brief.govCase}
                sourceMap={sourceMap}
              />
              {brief.replyAngles?.gov && (
                <div className="briefCard accent briefExtra">
                  <small>Government Reply speech angle</small>
                  <p>{brief.replyAngles.gov}</p>
                </div>
              )}
              {brief.bpExtensions?.closingGov?.length ? (
                <div className="briefExtra">
                  <h4>Closing Government extensions</h4>
                  <div className="briefExtGrid">
                    {brief.bpExtensions.closingGov.map((ex, i) => (
                      <article key={i} className="briefCard">
                        <strong>{ex.title}</strong>
                        <p>{ex.idea}</p>
                        <SourceChips ids={ex.sourceIds} sourceMap={sourceMap} />
                      </article>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>

            <section
              className={"briefSection" + (tab === "opp" ? " shown" : "")}
            >
              <h3 className="briefPrintHeading">Opposition Case</h3>
              <ArgumentCards
                side="Opp"
                args={brief.oppCase}
                sourceMap={sourceMap}
              />
              {brief.replyAngles?.opp && (
                <div className="briefCard accent briefExtra">
                  <small>Opposition Reply speech angle</small>
                  <p>{brief.replyAngles.opp}</p>
                </div>
              )}
              {brief.bpExtensions?.closingOpp?.length ? (
                <div className="briefExtra">
                  <h4>Closing Opposition extensions</h4>
                  <div className="briefExtGrid">
                    {brief.bpExtensions.closingOpp.map((ex, i) => (
                      <article key={i} className="briefCard">
                        <strong>{ex.title}</strong>
                        <p>{ex.idea}</p>
                        <SourceChips ids={ex.sourceIds} sourceMap={sourceMap} />
                      </article>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>

            <section
              className={"briefSection" + (tab === "clashes" ? " shown" : "")}
            >
              <h3 className="briefPrintHeading">Decisive Clashes &amp; Weighing</h3>
              <div className="briefClashes">
                {brief.clashes.map((c, i) => (
                  <article key={i} className="briefClashCard">
                    <h4>
                      Clash {i + 1}: {c.title}
                    </h4>
                    <div className="briefClashSplit">
                      <div>
                        <small>Government</small>
                        <p>{c.govPosition}</p>
                      </div>
                      <div>
                        <small>Opposition</small>
                        <p>{c.oppPosition}</p>
                      </div>
                    </div>
                    <div className="briefWeigh">
                      <small>How to weigh &amp; win</small>
                      <p>{c.weighing}</p>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section
              className={"briefSection" + (tab === "sources" ? " shown" : "")}
            >
              <h3 className="briefPrintHeading">
                Related Archive Motions &amp; Verified Sources
              </h3>
              {brief.related.length > 0 && (
                <div className="briefRelated">
                  <h4>Related motions in IUBDC archive</h4>
                  <div className="briefRelatedList">
                    {brief.related.map((r, i) => (
                      <article key={i} className="briefCard">
                        <div className="row spread">
                          <small>
                            {[r.event, r.year].filter(Boolean).join(" · ")}
                          </small>
                          {onPickMotion && (
                            <button
                              type="button"
                              className="plain"
                              onClick={() => onPickMotion(r)}
                            >
                              Prep this motion
                            </button>
                          )}
                        </div>
                        <strong>{r.title}</strong>
                        {r.info && <p>{r.info}</p>}
                      </article>
                    ))}
                  </div>
                </div>
              )}

              <div className="briefSources">
                <h4>Verified sources</h4>
                {brief.sources.length ? (
                  <ol className="briefSourceList">
                    {brief.sources.map((s) => (
                      <li key={s.id}>
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <strong>[{s.id}]</strong> {s.title}{" "}
                          <ExternalLink size={13} />
                        </a>
                        <small>{s.summary.slice(0, 220)}</small>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="briefEmpty">No external sources attached.</p>
                )}
              </div>
            </section>
          </div>

          <footer className="briefFooter">
            <div className="briefFeedback">
              <span>Was this brief solid for prep?</span>
              <button
                type="button"
                className={vote === 1 ? "active" : ""}
                aria-label="Helpful"
                onClick={() => void submitFeedback(1)}
              >
                <ThumbsUp size={15} />
              </button>
              <button
                type="button"
                className={vote === -1 ? "active" : ""}
                aria-label="Needs improvement"
                onClick={() => void submitFeedback(-1)}
              >
                <ThumbsDown size={15} />
              </button>
              {vote !== 0 && (
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onBlur={() => void submitFeedback(vote)}
                  maxLength={200}
                  placeholder="Optional note (e.g. missing local angle)"
                />
              )}
              {fbSaved && <small>Saved</small>}
            </div>
            <small className="briefDisclaimer">
              Check linked sources before quoting figures or dates in a round.
            </small>
          </footer>
        </div>
      )}
    </section>
  );
}
