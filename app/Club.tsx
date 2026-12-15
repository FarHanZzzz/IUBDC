"use client";
import {
  useState,
  useEffect,
  useMemo,
  useDeferredValue,
  type ReactNode,
} from "react";
import {
  Mic,
  BookOpen,
  Bookmark,
  UserRound,
  Trophy,
  ChevronRight,
  ChevronLeft,
  History,
  Shuffle,
  Search,
  Settings2,
  ExternalLink,
  Menu,
  X,
  Landmark,
  Users,
  Scale,
  Check,
  CalendarDays,
  Plus,
  ShieldCheck,
  Copy,
  RefreshCw,
  AudioLines,
  LibraryBig,
  Gavel,
  Clock3,
  Phone,
  Globe,
  Smartphone,
  Download,
  Share,
  Award,
  MapPin,
} from "lucide-react";
import stats from "./stats.json";
import {
  formats,
  chosen,
  type CatalogueMotion as Motion,
  type Round,
  clock,
  sides,
  order,
} from "./debate";
import { api, say, silence } from "./media";
import {
  themes,
  count,
  getSaved,
  toggleSaved,
  loadLibrary,
  openSetup,
  ddURL,
  helloURL,
} from "./library";
import { Directory, Account, Credentials, Avatar } from "./Community";
import { request } from "./sessionClient";
import { validateGmail } from "./emailValidation";
import type { Studio } from "./studio";

export function Brand() {
  return (
    <a href="/" className="seal">
      IUBDC
    </a>
  );
}
export function Top({
  view,
  name,
  me,
}: {
  view: string;
  name?: string;
  me?: Club["me"];
}) {
  const [open, set] = useState(false);
  return (
    <header className="mast">
      <div className="wrap">
        <Brand />
        <nav className={open ? "expanded" : ""}>
          {[
            ["", "Home"],
            ["setup", "Debate room"],
            ["motions", "Motion library"],
            ["tournaments", "Tournaments"],
            ["sessions", "Sessions"],
            ["history", "History"],
          ].map(([path, title]) => (
            <a
              href={"/" + path}
              className={view === path ? "here" : ""}
              key={path}
            >
              {title}
            </a>
          ))}
        </nav>
        <div className="row">
          <a className="navroom" href="/setup">
            <Mic />
            Debate room
          </a>
          <a className="profileButton" aria-label="My profile" href="/profile">
            <Avatar person={me} name={name} fallback={<UserRound />} />
          </a>
          <button
            aria-label="Navigation"
            className="menuBtn"
            onClick={() => set(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
export function Foot() {
  return (
    <footer className="clubFoot">
      <div className="wrap">
        <div className="footCol footBrand">
          <Brand />
          <a
            className="footPage"
            href="https://iubdc.vercel.app"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Globe size={15} />
            <span>iubdc.vercel.app</span>
          </a>
          <span className="footLoc">
            <MapPin size={14} />
            <span>Club Room - 1 · IUB, Bashundhara R/A, Dhaka</span>
          </span>
          <div className="footSocial" aria-label="IUBDC social pages">
            <a
              href="https://www.facebook.com/IUBDC"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="IUBDC Facebook"
              title="Facebook · IUBDC"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 4v2.2H8v3h2.5V21h3z"
                />
              </svg>
            </a>
            <a
              href="https://www.linkedin.com/search/results/all/?keywords=IUB%20Debate%20Club&origin=RICH_QUERY_SUGGESTION&heroEntityKey=urn%3Ali%3Aorganization%3A90415905&position=3"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="IUBDC LinkedIn"
              title="LinkedIn · IUB Debate Club"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M6.5 8.5a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6zM5 10h3v9.5H5V10zm5 0h2.9v1.3h.1c.4-.8 1.4-1.6 2.9-1.6 3.1 0 3.6 2 3.6 4.7v5.1h-3v-4.5c0-1.1 0-2.5-1.5-2.5s-1.8 1.2-1.8 2.4v4.6h-3V10z"
                />
              </svg>
            </a>
            <a
              href="https://www.instagram.com/iub_debate_club?lqvp=NTRhamRydjliMjhk"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="IUBDC Instagram"
              title="Instagram · @iub_debate_club"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  d="M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z"
                />
                <circle
                  cx="12"
                  cy="12"
                  r="4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" />
              </svg>
            </a>
          </div>
        </div>

        <div className="footCol footContacts">
          <span className="footLabel">Contact details</span>
          <a href="tel:01997423307">
            <Phone size={15} />
            <span>
              <strong>President</strong> · Namira Nisa · 01997423307
            </span>
          </a>
          <a href="tel:01307726701">
            <Phone size={15} />
            <span>
              <strong>Vice President</strong> · Farhan Sadeque · 01307726701
            </span>
          </a>
        </div>

        <div
          className="footCol footNav"
          role="navigation"
          aria-label="Footer navigation"
        >
          <span className="footLabel">Navigate</span>
          <a href="/motions">
            <LibraryBig size={15} />
            <span>Motion library</span>
          </a>
          <a href="/tournaments">
            <Trophy size={15} />
            <span>Tournaments</span>
          </a>
          <a href="/profile">
            <UserRound size={15} />
            <span>My profile</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
export function Home() {
  const [installOpen, setInstallOpen] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);
  useEffect(() => {
    const syncPrompt = () => setCanPrompt(!!window.__iubdcInstallPrompt);
    syncPrompt();
    window.addEventListener("iubdc:installable", syncPrompt);
    return () => window.removeEventListener("iubdc:installable", syncPrompt);
  }, []);

  const triggerInstall = async () => {
    const deferred = window.__iubdcInstallPrompt;
    if (deferred) {
      await deferred.prompt().catch(() => {});
      await deferred.userChoice.catch(() => {});
      window.__iubdcInstallPrompt = null;
      setCanPrompt(false);
      return;
    }
    setInstallOpen(true);
  };

  return (
    <>
      <section
        className="hero"
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return;
          e.currentTarget.style.setProperty(
            "--drift",
            (e.clientX / window.innerWidth - 0.5) * 12 + "px",
          );
        }}
      >
        <div className="heroLens" />
        <div className="atmosphere" aria-hidden="true">
          {Array.from({ length: 22 }, (_, i) => (
            <i
              key={i}
              style={{
                left: 47 + ((i * 29) % 53) + "%",
                top: ((i * 41) % 94) + "%",
                animationDelay: -i * 0.91 + "s",
              }}
            />
          ))}
        </div>
        <div className="wrap">
          <div className="heroCopy">
            <div className="broadcast">
              <span className="liveDot" aria-hidden="true" />
              <AudioLines />
              IUBDC • Est. 1999 • Independent University, Bangladesh
            </div>
            <h1>Take the floor.</h1>
            <p>
              Where voices shape the future. Founded in 1999 at Independent
              University, Bangladesh — pick a motion, face a live bench, or
              practise with Gemini AI.
            </p>
            <div className="heroActions">
              <a className="gold" href="/setup">
                <Mic />
                Start a debate
              </a>
              <a className="glass" href="/motions">
                <LibraryBig />
                Motion library
              </a>
              <a className="glass" href="/sessions">
                <Users />
                Live sessions
              </a>
            </div>
            <div className="heroStats" aria-label="Club highlights">
              <div>
                <strong>Est. 1999</strong>
                <span>Pioneer IUB club</span>
              </div>
              <div>
                <strong>1st in BD</strong>
                <span>UADC Asian Open Champions</span>
              </div>
              <div>
                <strong>WUDC 2024</strong>
                <span>ESL Quarterfinals (300+ teams)</span>
              </div>
              <div>
                <strong>46,573+</strong>
                <span>Tournament motions</span>
              </div>
            </div>
          </div>
        </div>
      </section>
      <main className="wrap welcome">
        <div className="quickModes">
          {[
            [
              "/setup?mode=ai",
              "Solo · Gemini AI",
              "AI practice",
              "Hear a rebuttal and get a spoken verdict.",
              "/mode-ai.jpg",
            ],
            [
              "/setup?mode=live",
              "Multi-speaker · Live",
              "Live debate",
              "Choose a role and invite the other bench.",
              "/mode-live.jpg",
            ],
            [
              "/tournaments",
              "Club · Draws & Brackets",
              "Tournaments",
              "Register your team or view the draw.",
              "/mode-tournaments.jpg",
            ],
          ].map(([url, tag, title, blurb, img]) => (
            <a key={url} href={url}>
              <span>
                <img src={img} alt="" width={80} height={80} />
              </span>
              <div>
                <em className="modeTag">{tag}</em>
                <h3>{title}</h3>
                <small>{blurb}</small>
              </div>
              <ChevronRight />
            </a>
          ))}
        </div>

        <section
          className="clubHeritage"
          aria-label="Our philosophy and flagship events"
        >
          <article className="heritageStory">
            <span className="heritageEyebrow">Our Philosophy · Est. 1999</span>
            <h2>Teaching. Competing. Developing. Debating.</h2>
            <p>
              Founded in 1999 as one of the first student clubs at Independent
              University, Bangladesh, IUBDC transforms debating into a lifelong
              journey of critical analysis, empathetic listening, and speaking
              with conviction—representing Bangladesh across Ireland, Turkey,
              South Africa, and Indonesia.
            </p>
            <div className="heritageMeta">
              <span>
                <MapPin size={14} /> Club Room - 1, IUB (Bashundhara R/A)
              </span>
              <span>
                <Users size={14} /> Faculty Coordinator: Israt Taslim (BC 8005D)
              </span>
              <span>
                <CalendarDays size={14} /> Weekly &amp; bi-weekly practice ·
                Annual recruitment
              </span>
            </div>
          </article>
          <div className="flagshipGrid">
            {[
              [
                "Intra-IUB",
                "Debattle",
                "Flagship intra-university tournament simulating competitive parliamentary rounds.",
              ],
              [
                "National Circuit",
                "Wordplay & Shevoulution",
                "Nationally recognized inter-university tournaments hosted by IUBDC.",
              ],
              [
                "International",
                "Ascension",
                "International debate tournament strengthening Bangladesh’s global debating footprint.",
              ],
              [
                "Beyond Debating",
                "Workshops & Outreach",
                "Training camps, mentorship, public speaking workshops, and community advocacy.",
              ],
            ].map(([tag, title, copy]) => (
              <article key={title} className="flagshipCard">
                <em className="modeTag">{tag}</em>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </section>

        <div className="spread row sectionHead">
          <h2>Explore by topic</h2>
          <a href="/motions">
            View all motions <ChevronRight />
          </a>
        </div>
        <div className="topics">
          {themes.map((title, i) => (
            <a key={title} href={"/motions?topic=" + encodeURIComponent(title)}>
              <span className={"drawing art" + i} />
              <div>
                <h3>{title}</h3>
                <small>
                  {count((stats.topics as Record<string, number>)[title] || 0)}{" "}
                  motions
                </small>
              </div>
              <ChevronRight />
            </a>
          ))}
        </div>

        <section className="clubAchievements" aria-label="Club achievements">
          <div className="spread row sectionHead">
            <h2>Club achievements</h2>
            <a
              href="https://iub.ac.bd/campus-life/clubs-at-iub/iub-debate-club"
              target="_blank"
              rel="noopener noreferrer"
            >
              Official IUB profile <ExternalLink size={15} />
            </a>
          </div>
          <div className="achievementGrid">
            {[
              [
                "2024 · International",
                true,
                "WUDC ESL Quarterfinals",
                "Ahmad Tousif Jami & Zobayer Ahmed advanced among 300+ teams worldwide, defeating Princeton, Columbia, Waterloo, Macquarie, and Victoria University of Wellington.",
              ],
              [
                "2018 · International",
                true,
                "UADC Open Champions (Bandung, Indonesia)",
                "First institution from Bangladesh to claim the United Asian Debate Championship Asian Open title.",
              ],
              [
                "2022 · National",
                false,
                "Bangladesh Debating Council Nationals Champions",
                "Ahmad Tousif Jami (Tournament & Final Best Speaker) & Wasi Chowdhury triumphed over BRACU, IBA (DU), and NSU.",
              ],
              [
                "2025 · National",
                false,
                "BUTEX Entwine 3.0 Runner-Up",
                "Aarham Ferdous Khan & Senin Chowdhury (4th Best Speaker), building on AUW Inter-Varsity (2022) and East West Contention (2018) Runner-Up finishes.",
              ],
            ].map(([badge, intl, title, desc]) => (
              <article
                key={String(title)}
                className={"achievementCard" + (intl ? " intl" : "")}
              >
                <span className={"achBadge" + (intl ? " warm" : "")}>
                  <Award size={14} />
                  {badge}
                </span>
                <h3>{title}</h3>
                <p>{desc}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="studioSection" aria-label="Inside the studio">
          <div className="spread row sectionHead">
            <h2>Inside the studio</h2>
            <a href="/sessions">
              Open live rooms <ChevronRight />
            </a>
          </div>
          <div className="clubPillars">
            <article className="pillarCard">
              <span className="pillarIcon">
                <Landmark />
              </span>
              <h3>Claim Your Speaker Bench</h3>
              <p>
                Pick Government or Opposition and enroll in an open speaker slot
                (PM, LO, DPM, Whip) or join any lobby as a Judge.
              </p>
            </article>
            <article className="pillarCard">
              <span className="pillarIcon warm">
                <Users />
              </span>
              <h3>Spectate Live as Audience</h3>
              <p>
                Follow any ongoing club debate in real-time audience mode with
                live floor timers and transcripts without disrupting the bench.
              </p>
            </article>
            <article className="pillarCard">
              <span className="pillarIcon">
                <Mic />
              </span>
              <h3>Gemini AI &amp; Club Archive</h3>
              <p>
                Train solo with spoken AI rebuttals and adjudications, save
                recordings, and compete in club-wide tournaments.
              </p>
            </article>
          </div>
        </section>

        <section className="appBanner" aria-label="Mobile app installation">
          <div className="appBannerCopy">
            <span className="appBadge">
              <Smartphone size={15} />
              iPhone &amp; Android App
            </span>
            <h2>Use IUBDC like a native app on iPhone &amp; Android</h2>
            <p>
              Install to your home screen for full-screen live debates, voice
              practice, and instant access—no app store required.
            </p>
          </div>
          <div className="appBannerActions">
            <button type="button" className="gold" onClick={triggerInstall}>
              <Download size={18} />
              {canPrompt ? "Install App Now" : "Install App"}
            </button>
            <button
              type="button"
              className="glass"
              onClick={() => setInstallOpen(true)}
            >
              <Share size={17} />
              iPhone &amp; Android guide
            </button>
          </div>
        </section>

        {installOpen && (
          <dialog
            className="installDialog"
            ref={(el) => {
              if (el && !el.open) el.showModal();
            }}
            onCancel={() => setInstallOpen(false)}
            onClick={(e) => {
              if (e.target === e.currentTarget) setInstallOpen(false);
            }}
          >
            <div className="inner">
              <div className="row spread">
                <h2>Install IUBDC App</h2>
                <button
                  type="button"
                  aria-label="Close"
                  className="icon"
                  onClick={() => setInstallOpen(false)}
                >
                  <X />
                </button>
              </div>
              <p className="installLead">
                IUBDC runs in full-screen standalone mode on both iPhone and
                Android with live microphone, camera, and instant updates.
              </p>
              <div className="installSteps">
                <div className="installCard">
                  <h3>iPhone &amp; iPad (Safari)</h3>
                  <ol>
                    <li>Open <strong>iubdc.vercel.app</strong> in Safari.</li>
                    <li>Tap the <strong>Share</strong> icon (square with arrow).</li>
                    <li>Scroll and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
                  </ol>
                </div>
                <div className="installCard">
                  <h3>Android (Chrome &amp; APK)</h3>
                  <ol>
                    <li>Open <strong>iubdc.vercel.app</strong> in Chrome and tap <strong>Install app</strong> (or menu <strong>⋮</strong> → <strong>Install app</strong>).</li>
                    <li>Need a standalone <code>.apk</code>? Paste <code>https://iubdc.vercel.app</code> into <strong>PWABuilder.com</strong> to package the signed Android APK directly.</li>
                  </ol>
                </div>
              </div>
              <div className="row">
                <button
                  type="button"
                  className="greenBtn"
                  onClick={() => setInstallOpen(false)}
                >
                  Got it
                </button>
              </div>
            </div>
          </dialog>
        )}
      </main>
    </>
  );
}
function Intro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="intro">
      <div className="wrap">
        <h1>{title}</h1>
        {children}
      </div>
    </section>
  );
}
const short = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/this house believes that/g, "thbt")
    .replace(/this house would/g, "thw")
    .replace(/this house regrets/g, "thr")
    .replace(/this house opposes/g, "tho")
    .replace(/this house supports/g, "ths")
    .replace(/this house prefers/g, "thp")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const base = {
  topic: "",
  style: "",
  year: "",
  source: "",
  level: "",
  kind: "",
  saved: false,
};
export function Library() {
  const [list, setList] = useState<Motion[]>([]);
  const [error, err] = useState("");
  const [filters, filter] = useState(base);
  const [name, search] = useState("");
  const [sort, sortBy] = useState("Newest");
  const [page, turn] = useState(1);
  const [show, setShow] = useState(false);
  const [saved, save] = useState<string[]>([]);
  const [details, select] = useState<Motion>();
  const [event, eventId] = useState("");
  const q = useDeferredValue(name);
  function load() {
    err("");
    loadLibrary()
      .then(setList)
      .catch(() => err("The archive could not be loaded. Please retry."));
  }
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    search(params.get("q") || "");
    filter({
      ...base,
      topic: params.get("topic") || "",
      saved: params.has("saved"),
    });
    eventId(params.get("draw") || "");
    save(getSaved());
    load();
  }, []);
  const index = useMemo(
    () =>
      list.map((m) =>
        short(
          [m.title, m.event, m.place, m.round, m.tags.join(" "), m.kind].join(
            " ",
          ),
        ),
      ),
    [list],
  );
  const facets = useMemo(() => {
    function choices(k: "year" | "style" | "kind" | "level") {
      const counts = new Map<string, number>();
      for (const row of list) {
        const s = row[k];
        if (s && s.length < 50) counts.set(s, (counts.get(s) || 0) + 1);
      }
      return Array.from(counts.keys())
        .filter((s) => (k === "year" ? /^\d{4}$/.test(s) : counts.get(s)! >= 3))
        .sort();
    }
    return {
      topic: Object.keys(stats.topics).sort(),
      style: choices("style"),
      year: choices("year").reverse(),
      level: choices("level"),
      kind: choices("kind"),
      source: ["HelloMotions", "DebateData"],
    };
  }, [list]);
  const result = useMemo(() => {
    const words = short(q).split(" ").filter(Boolean),
      f = filters,
      book = new Set(saved);
    const out = list.filter(
      (m, i) =>
        (!f.saved || book.has(m.id)) &&
        (!f.topic || m.tags.includes(f.topic)) &&
        (!f.style || m.style === f.style) &&
        (!f.year || m.year === f.year) &&
        (!f.level || m.level === f.level) &&
        (!f.kind || m.kind === f.kind) &&
        (!f.source || (f.source === "HelloMotions" ? m.hello : m.dd)) &&
        words.every((w) => index[i].includes(w)),
    );
    if (sort === "Oldest") out.reverse();
    if (sort === "Tournament")
      out.sort((a, b) => a.event.localeCompare(b.event));
    return out;
  }, [list, index, q, filters, sort, saved]);
  const pages = Math.max(1, Math.ceil(result.length / 12));
  const current = Math.min(page, pages);
  const change = (v: Partial<typeof base>) => {
    filter({ ...filters, ...v });
    turn(1);
  };
  const reset = () => {
    search("");
    change(base);
    sortBy("Newest");
  };
  const choose = (m: Motion) => {
    if (event) {
      sessionStorage.setItem("draw:" + event, JSON.stringify(m));
      location.assign("/tournaments?event=" + encodeURIComponent(event));
    } else openSetup(m);
  };
  function bookmark(m: Motion) {
    return (
      <button
        className="saveMotion"
        aria-label={
          saved.includes(m.id) ? "Remove bookmark" : "Bookmark motion"
        }
        onClick={() => save(toggleSaved(m.id))}
      >
        <Bookmark fill={saved.includes(m.id) ? "currentColor" : "none"} />
      </button>
    );
  }
  return (
    <>
      <Intro title="Motion library">
        <p>
          {count(stats.size)} motions from{" "}
          <a href="https://hellomotions.org/" target="_blank" rel="noreferrer">
            HelloMotions
          </a>{" "}
          and{" "}
          <a
            href="https://debatedata.io/?dateFrom=1981&dateTo=2026"
            target="_blank"
            rel="noreferrer"
          >
            DebateData
          </a>
        </p>
        <div className="searchline">
          <div className="searchbox">
            <Search />
            <input
              value={name}
              type="search"
              onChange={(e) => {
                search(e.target.value);
                turn(1);
              }}
              placeholder="Search motions, tournaments, topics or countries"
              aria-label="Search motions"
            />
          </div>
          <button
            className="gold"
            disabled={!result.length}
            onClick={() =>
              select(result[Math.floor(Math.random() * result.length)])
            }
          >
            <Shuffle />
            Shuffle motion
          </button>
        </div>
      </Intro>
      <main className="wrap catalog">
        <button className="facetBtn" onClick={() => setShow(!show)}>
          <Settings2 />
          Filters
        </button>
        <div className={"facets " + (show ? "shown" : "")}>
          <div className="row spread">
            <h3>
              <Settings2 />
              Filters
            </h3>
            <button className="plain" onClick={reset}>
              Clear all
            </button>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={filters.saved}
              onChange={(e) => change({ saved: e.target.checked })}
            />
            Saved motions ({saved.length})
          </label>
          {(Object.keys(facets) as Array<keyof typeof facets>).map((k, i) => (
            <label className="facet" key={k}>
              {["Topic", "Format", "Year", "Level", "Motion type", "Source"][i]}
              <select
                value={filters[k]}
                onChange={(e) => change({ [k]: e.target.value })}
              >
                <option value="">All</option>
                {facets[k].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          ))}
          <small>Archive updated {stats.updated}</small>
        </div>
        <div className="results">
          {event && (
            <p className="feedback">
              Choose the tournament motion, then publish your draw.
            </p>
          )}
          <div className="row spread resultTitle">
            <h3>
              {list.length
                ? count(result.length) + " motions"
                : "Loading archive…"}
            </h3>
            <select
              aria-label="Sort results"
              value={sort}
              onChange={(e) => {
                sortBy(e.target.value);
                turn(1);
              }}
            >
              {["Newest", "Oldest", "Tournament"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
          {error && <button onClick={load}>{error} Retry</button>}
          {list.length > 0 && !result.length && (
            <div className="blank">
              <Bookmark />
              <h2>No matching motions</h2>
              <button onClick={reset}>Reset search</button>
            </div>
          )}
          {result.slice((current - 1) * 12, current * 12).map((m) => (
            <article className="motionRow" key={m.id}>
              <div className="row spread">
                <div className="motionMeta">
                  {[m.year, m.style, m.event, m.round !== m.year && m.round]
                    .filter(Boolean)
                    .join("  ·  ")}
                </div>
                {bookmark(m)}
              </div>
              <button className="motionTitle" onClick={() => select(m)}>
                {m.title}
              </button>
              <div className="row spread">
                <div className="tags">
                  {m.tags.slice(0, 3).map((t) => (
                    <button key={t} onClick={() => change({ topic: t })}>
                      {t}
                    </button>
                  ))}
                </div>
                <button className="plain use" onClick={() => choose(m)}>
                  {event ? "Choose for draw" : "Use motion"}
                </button>
              </div>
            </article>
          ))}
          {result.length > 0 && (
            <div className="pagination row">
              <button
                disabled={current <= 1}
                onClick={() => {
                  turn(current - 1);
                  window.scrollTo(0, 200);
                }}
              >
                <ChevronLeft />
                Previous
              </button>
              <span>
                {current} / {count(pages)}
              </span>
              <button
                disabled={current === pages}
                onClick={() => {
                  turn(current + 1);
                  window.scrollTo(0, 200);
                }}
              >
                Next
                <ChevronRight />
              </button>
            </div>
          )}
        </div>
      </main>
      {details && (
        <dialog
          className="detail"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => select(undefined)}
        >
          <div className="inner">
            <div className="row spread">
              <small>
                {details.style} · {details.year}
              </small>
              <button
                className="icon"
                onClick={() => select(undefined)}
                aria-label="Close"
              >
                <X />
              </button>
            </div>
            <h2>{details.title}</h2>
            <p>
              {[details.event, details.round, details.place, details.level]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {details.info && (
              <>
                <h3>Info slide</h3>
                <p>{details.info}</p>
              </>
            )}
            <div className="tags">
              {details.tags.map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
            <div className="row">
              {details.dd && (
                <a href={ddURL(details.title)} target="_blank" rel="noreferrer">
                  DebateData <ExternalLink />
                </a>
              )}
              {details.hello && (
                <a
                  href={helloURL(details.hello)}
                  target="_blank"
                  rel="noreferrer"
                >
                  HelloMotions <ExternalLink />
                </a>
              )}
            </div>
            <div className="row">
              {bookmark(details)}
              <button className="gold" onClick={() => choose(details)}>
                {event ? "Choose for draw" : "Set up debate"}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
export type Club = {
  me: {
    uid: string;
    display: string;
    email?: string;
    club: string;
    bio: string;
    role: string;
    preferred: number;
    handle: string;
    online: boolean;
    logins: number;
    last_login: string;
    hosted: number;
    has_avatar?: boolean;
    avatar_v?: number;
    reset_requested?: boolean;
  };
  people: Club["me"][];
  events: {
    id: string;
    title: string;
    format: number;
    details: string;
    starts: number;
    stage: string;
    motion?: string;
  }[];
  entries: { event: string; uid: string; display: string; team: string }[];
  fixtures: {
    id: string;
    event: string;
    gov: string;
    opp: string;
    winner: string;
    invite: string;
  }[];
};
export function ClubPages({
  view,
  s,
  club,
  setClub,
  review,
}: {
  view: string;
  s: Studio;
  club?: Club;
  setClub: (c: Club) => void;
  review: (r: Round) => void;
}) {
  const [current, setCurrent] = useState("");
  const [newEvent, create] = useState(false);
  const [busy, wait] = useState(false);
  const [error, tell] = useState("");
  const [picked, choose] = useState<Motion>();
  const [saved, num] = useState(0);
  const [copy, mark] = useState(false);
  const [edit, editProfile] = useState(false);
  async function fitPhoto(file: File): Promise<Blob> {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
      throw Error("Choose a JPEG, PNG or WebP image.");
    if (file.size <= 400000) return file;
    const img = await createImageBitmap(file);
    try {
      const side = Math.min(512, Math.max(img.width, img.height));
      const scale = side / Math.max(img.width, img.height);
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      for (const type of ["image/webp", "image/jpeg"]) {
        const out = await new Promise<Blob | null>((resolve) =>
          c.toBlob(resolve, type, 0.85),
        );
        if (out && out.size <= 400000) return out;
      }
      throw Error("Image is too large. Choose one under 400 KB.");
    } finally {
      img.close();
    }
  }
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("event") || "";
    setCurrent(id);
    choose(JSON.parse(sessionStorage.getItem("draw:" + id) || "null"));
    num(getSaved().length);
  }, []);
  async function send(data: any) {
    wait(true);
    tell("");
    try {
      const c = await api("club", { ...data, directory: view === "profile" });
      setClub(c);
      create(false);
      editProfile(false);
      if (data.action === "profile") {
        s.name = c.me.display;
        localStorage.setItem("alias", s.name);
        s.sync();
      }
    } catch (e) {
      tell(e instanceof Error ? e.message : "Could not save.");
    } finally {
      wait(false);
    }
  }
  const me = club?.me,
    root = me?.role === "super",
    admin = root || me?.role === "admin";
  const total = s.history.reduce(
    (n, r) => n + r.log.reduce((n, o) => n + (o.synthetic ? 0 : o.seconds), 0),
    0,
  );
  const tournament = club?.events.find((e) => e.id === current);
  const entries = club?.entries.filter((e) => e.event === current) || [];
  const fixtures = club?.fixtures.filter((e) => e.event === current) || [];
  const team = (uid: string) => entries.find((e) => e.uid === uid)?.team;
  const name = me?.display || s.name;
  const registered = me && team(me.uid);
  return (
    <>
      <Intro
        title={
          view === "history"
            ? "Round history"
            : view === "profile"
              ? "My profile"
              : "Tournaments"
        }
      >
        <p>
          {view === "history"
            ? "Recordings and reviews on this device"
            : view === "profile"
              ? name
              : "Online competition at IUBDC"}
        </p>
      </Intro>
      <main className="wrap community">
        {error && (
          <p role="alert" className="feedback">
            {error}
          </p>
        )}
        {view === "history" ? (
          <>
            {!s.history.length && (
              <div className="blank">
                <History />
                <h2>Your first round starts here</h2>
                <p>
                  Host a debate to replay speeches and review the arguments.
                </p>
                <a className="gold" href="/setup">
                  Set up a debate
                </a>
              </div>
            )}
            {s.history.map((r) => (
              <div className="motionRow" key={r.id}>
                <small>
                  {new Date(r.date).toLocaleString()} · {formats[r.c.f]} ·{" "}
                  {r.log.length} speeches
                </small>
                <h2>{chosen(r.c).title}</h2>
                <div className="row">
                  <button onClick={() => review(r)}>Round analysis</button>
                  <button
                    onClick={() => {
                      if (confirm("Delete the saved round and its audio?"))
                        s.remove(r);
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </>
        ) : !club || (!me && view === "profile") ? (
          <Account />
        ) : view === "profile" && me ? (
          <>
            <div className="panel member">
              <div className="row">
                <span className="monogram">
                  <Avatar person={me} name={name} />
                </span>
                <div>
                  <h2>{name}</h2>
                  <small>
                    {me.role === "super"
                      ? "Super admin"
                      : admin
                        ? "Administrator"
                        : "Debater"}{" "}
                    · {me.club || "Independent"} · {formats[me.preferred]}
                    {me.email ? " · " + me.email : ""}
                  </small>
                </div>
              </div>
              {me.bio && <p>{me.bio}</p>}
              {!me.email && (
                <p className="err" role="status">
                  Add your @gmail.com address in Edit profile so IUBDC can send
                  you club notifications and password resets.
                </p>
              )}
              <button onClick={() => editProfile(!edit)}>
                {edit ? "Cancel" : "Edit profile"}
              </button>
            </div>
            {edit && (
              <form
                className="panel fields"
                onSubmit={(e) => {
                  e.preventDefault();
                  const d = Object.fromEntries(new FormData(e.currentTarget));
                  const rawEmail = String(d.email || "").trim();
                  if (rawEmail) {
                    const gmail = validateGmail(rawEmail);
                    if (!gmail.ok) {
                      tell(gmail.error);
                      return;
                    }
                    d.email = gmail.email;
                  }
                  send({ ...d, action: "profile", format: Number(d.format) });
                }}
              >
                <div className="avatarRow">
                  <span className="monogram">
                    <Avatar person={me} name={name} />
                  </span>
                  <div className="fields">
                    <label>
                      Profile picture
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={busy}
                        onChange={async (e) => {
                          const input = e.currentTarget;
                          const file = input.files?.[0];
                          if (!file) return;
                          wait(true);
                          tell("");
                          try {
                            await request("avatar", await fitPhoto(file));
                            setClub(
                              await api("club", {
                                action: "read",
                                directory: root,
                              }),
                            );
                          } catch (err) {
                            tell(
                              err instanceof Error
                                ? err.message
                                : "Could not upload picture.",
                            );
                          } finally {
                            input.value = "";
                            wait(false);
                          }
                        }}
                      />
                    </label>
                    <small>JPEG, PNG or WebP up to 400 KB.</small>
                    {me.has_avatar && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          wait(true);
                          tell("");
                          try {
                            setClub(
                              await api("club", {
                                action: "removeAvatar",
                                directory: root,
                              }),
                            );
                          } catch (err) {
                            tell(
                              err instanceof Error
                                ? err.message
                                : "Could not remove picture.",
                            );
                          } finally {
                            wait(false);
                          }
                        }}
                      >
                        Remove picture
                      </button>
                    )}
                  </div>
                </div>
                <label>
                  Display name
                  <input
                    name="name"
                    defaultValue={name}
                    required
                    maxLength={40}
                  />
                </label>
                <label>
                  Gmail address
                  <input
                    type="email"
                    name="email"
                    defaultValue={me.email || ""}
                    placeholder="yourname@gmail.com"
                    maxLength={120}
                    onChange={(e) => {
                      const v = e.currentTarget.value.trim();
                      const r = v ? validateGmail(v) : null;
                      e.currentTarget.setCustomValidity(
                        r && !r.ok ? r.error : "",
                      );
                      tell("");
                    }}
                  />
                </label>
                <label>
                  Club or university
                  <input name="club" defaultValue={me.club} maxLength={80} />
                </label>
                <label>
                  Preferred format
                  <select name="format" defaultValue={me.preferred}>
                    {formats.map((f, i) => (
                      <option value={i} key={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  About you
                  <textarea maxLength={240} defaultValue={me.bio} name="bio" />
                </label>
                <button className="primary" disabled={busy}>
                  Save profile
                </button>
              </form>
            )}
            <div className="profileStats">
              {[
                ["Hosted rounds", s.history.length, "/history"],
                ["Recorded floor time", clock(total), "/history"],
                ["Saved motions", saved, "/motions?saved=1"],
                [
                  "Tournament entries",
                  club.entries.filter((e) => e.uid === me?.uid).length,
                  "/tournaments",
                ],
              ].map(([k, n, url]) => (
                <a href={String(url)} className="panel" key={k}>
                  <h2>{n}</h2>
                  <small>{k}</small>
                </a>
              ))}
            </div>
            <button
              onClick={async () => {
                await request("account", { action: "logout" });
                localStorage.removeItem("alias");
                location.assign("/profile");
              }}
            >
              Sign out
            </button>
            <Credentials handle={me.handle} />
            {root && <Directory club={club} send={send} />}
          </>
        ) : !tournament ? (
          <>
            <div className="row spread">
              <h2>Club events</h2>
              {admin && (
                <button className="greenBtn" onClick={() => create(!newEvent)}>
                  {newEvent ? (
                    "Cancel"
                  ) : (
                    <>
                      <Plus />
                      Create tournament
                    </>
                  )}
                </button>
              )}
            </div>
            {newEvent && (
              <form
                className="panel fields"
                onSubmit={(e) => {
                  e.preventDefault();
                  const d = Object.fromEntries(new FormData(e.currentTarget));
                  send({
                    ...d,
                    starts: new Date(String(d.starts)).getTime(),
                    format: Number(d.format),
                    action: "create",
                  });
                }}
              >
                <h3>New online tournament</h3>
                <label>
                  Tournament name
                  <input name="title" required maxLength={90} />
                </label>
                <label>
                  Date and time ·{" "}
                  {Intl.DateTimeFormat().resolvedOptions().timeZone}
                  <input type="datetime-local" name="starts" required />
                </label>
                <label>
                  Format
                  <select name="format" defaultValue="1">
                    <option value="0">Quick duel</option>
                    <option value="1">Asian Parliamentary</option>
                  </select>
                </label>
                <label>
                  Registration details
                  <textarea
                    name="details"
                    placeholder="Eligibility, team size and check-in details"
                    maxLength={700}
                  />
                </label>
                <small>
                  One online round with an even draw. Each registration
                  represents one bench.
                </small>
                <button className="primary" disabled={busy}>
                  Open registration
                </button>
              </form>
            )}
            {!newEvent && !club.events.length && (
              <div className="blank">
                <Trophy />
                <h2>No tournaments scheduled</h2>
                <p>
                  {admin
                    ? "Create an event to open registration for your club."
                    : "Check back when your club opens registration."}
                </p>
                <a href="/setup" className="gold">
                  Practice a round
                </a>
              </div>
            )}
            {club.events.map((e) => (
              <a
                className="eventCard panel"
                key={e.id}
                href={"/tournaments?event=" + e.id}
              >
                <CalendarDays />
                <div>
                  <small>
                    {new Date(e.starts).toLocaleString()} · {formats[e.format]}
                  </small>
                  <h2>{e.title}</h2>
                  <p>
                    {e.stage} ·{" "}
                    {club.entries.filter((a) => a.event === e.id).length} teams
                  </p>
                </div>
                <ChevronRight />
              </a>
            ))}
          </>
        ) : (
          <>
            <div className="row spread">
              <a href="/tournaments">All tournaments</a>
              <button onClick={() => send({ action: "read" })}>
                <RefreshCw />
                Refresh
              </button>
            </div>
            <section className="panel eventDetail">
              <small>
                {tournament.stage} · {formats[tournament.format]} ·{" "}
                {new Date(tournament.starts).toLocaleString()}
              </small>
              <h2>{tournament.title}</h2>
              <p>{tournament.details}</p>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(location.href);
                    mark(true);
                  } catch {
                    tell(location.href);
                  }
                }}
              >
                <Copy />
                {copy ? "Link copied" : "Copy event link"}
              </button>
              {me?.role === "super" && (
                <button
                  className="danger"
                  onClick={() => {
                    if (
                      confirm(
                        "Delete this tournament, registrations and draw permanently?",
                      )
                    )
                      send({ action: "deleteEvent", event: current });
                  }}
                >
                  Delete tournament
                </button>
              )}
              {admin && tournament.stage === "Registration" && (
                <details>
                  <summary>Edit tournament</summary>
                  <form
                    className="fields"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = Object.fromEntries(
                        new FormData(e.currentTarget),
                      );
                      send({
                        ...data,
                        action: "editEvent",
                        event: current,
                        format: tournament.format,
                        starts: new Date(String(data.starts)).getTime(),
                      });
                    }}
                  >
                    <label>
                      Title
                      <input
                        name="title"
                        required
                        defaultValue={tournament.title}
                      />
                    </label>
                    <label>
                      Future start
                      <input
                        name="starts"
                        type="datetime-local"
                        required
                        defaultValue={new Date(
                          tournament.starts -
                            new Date(tournament.starts).getTimezoneOffset() *
                              60000,
                        )
                          .toISOString()
                          .slice(0, 16)}
                      />
                    </label>
                    <label>
                      Details
                      <textarea
                        name="details"
                        defaultValue={tournament.details}
                      />
                    </label>
                    <button>Save tournament</button>
                  </form>
                </details>
              )}
              {tournament.stage === "Registration" &&
                (!me ? (
                  <a href="/profile">Sign in to register</a>
                ) : registered ? (
                  <button
                    onClick={() => send({ action: "withdraw", event: current })}
                  >
                    Withdraw {registered}
                  </button>
                ) : (
                  <form
                    className="row"
                    onSubmit={(e) => {
                      e.preventDefault();
                      send({
                        action: "register",
                        team: new FormData(e.currentTarget).get("team"),
                        event: current,
                      });
                    }}
                  >
                    <input
                      placeholder="Your team name"
                      name="team"
                      required
                      maxLength={60}
                    />
                    <button className="greenBtn" disabled={busy}>
                      Register
                    </button>
                  </form>
                ))}
            </section>
            {admin && tournament.stage === "Registration" && (
              <section className="panel eventDetail">
                <h3>Prepare the draw</h3>
                <p>
                  Randomly pair an even field of 2–100 benches. Publishing
                  closes registration and releases the motion.
                </p>
                {picked && <h2>{picked.title}</h2>}
                <div className="row">
                  <a href={"/motions?draw=" + current}>
                    {picked ? "Change motion" : "Select motion"}
                  </a>
                  <button
                    disabled={!picked || busy}
                    onClick={() =>
                      send({ action: "draw", event: current, motion: picked })
                    }
                  >
                    Publish draw
                  </button>
                  <button
                    onClick={() => {
                      if (confirm("Cancel this event?"))
                        send({ action: "cancel", event: current });
                    }}
                  >
                    Cancel event
                  </button>
                </div>
              </section>
            )}
            {tournament.motion && (
              <section className="panel eventDetail">
                <h3>Round motion</h3>
                <h2>{JSON.parse(tournament.motion).title}</h2>
                {fixtures.map((f) => (
                  <div key={f.id} className="line">
                    <strong>
                      {team(f.gov)} (Gov) vs {team(f.opp)} (Opp)
                    </strong>
                    {f.winner && <p>Winner · {team(f.winner)}</p>}
                    {!f.winner && f.gov === me?.uid && (
                      <button
                        onClick={() =>
                          openSetup(JSON.parse(tournament.motion!), {
                            format: tournament.format,
                            fixture: f.id,
                          })
                        }
                      >
                        Host room
                      </button>
                    )}
                    {!f.winner &&
                      f.opp === me?.uid &&
                      (f.invite ? (
                        <a href={"/room" + f.invite}>Join room</a>
                      ) : (
                        <p>
                          Waiting for the host. Refresh when the room is ready.
                        </p>
                      ))}
                    {admin && tournament.stage === "Live" && (
                      <div className="row">
                        Award win{" "}
                        {[f.gov, f.opp].map((uid) => (
                          <button
                            key={uid}
                            disabled={busy}
                            onClick={() =>
                              send({ action: "winner", fixture: f.id, uid })
                            }
                          >
                            {team(uid)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {admin && tournament.stage === "Live" && (
                  <button
                    onClick={() => send({ action: "finish", event: current })}
                  >
                    Publish final results
                  </button>
                )}
              </section>
            )}
            <section className="panel">
              <h3>
                <Users />
                {entries.length} registered teams
              </h3>
              {entries.map((e) => (
                <div key={e.uid} className="row spread line">
                  {e.team}
                  <small>{e.display}</small>
                </div>
              ))}
            </section>
          </>
        )}
      </main>
    </>
  );
}
export function Setup({
  s,
  club,
  rules,
}: {
  s: Studio;
  club?: Club;
  rules: () => void;
}) {
  const [field, fields] = useState({
    name: "",
    roleIndex: 0,
    autoTeam: true,
    side: 0,
    f: 1,
    seconds: 120,
    opponent: "Pass the mic",
    judge: "Self-review",
    prep: false,
    fixture: "",
  });
  const [motion, select] = useState<Motion>();
  const [randomizing, setBusy] = useState(false);
  const [problem, tell] = useState("");
  const update = (v: Partial<typeof field>) => fields((x) => ({ ...x, ...v }));
  useEffect(() => {
    select(JSON.parse(sessionStorage.getItem("choice") || "null") || undefined);
    const fixture = JSON.parse(sessionStorage.getItem("fixture") || "null");
    const draft = JSON.parse(sessionStorage.getItem("draft") || "null");
    if (draft) {
      const { names, ...options } = draft;
      update(options);
      setRoster(names || {});
    }
    const mode = new URLSearchParams(location.search).get("mode");
    if (mode === "ai")
      update({
        opponent: "AI opponent",
        judge: "AI judge",
        f: 0,
        side: 0,
        roleIndex: 0,
        seconds: 60,
      });
    if (mode === "live")
      update({ opponent: "Live opponent", judge: "Human judge" });
    if (mode === "edit") {
      const old = JSON.parse(sessionStorage.getItem("room") || "null");
      if (old) {
        const { names, selected, ...settings } = old;
        update(settings);
        setRoster(names || {});
        select(selected);
      }
    }

    if (fixture)
      update({
        roleIndex: 0,
        fixture: fixture.fixture,
        side: 0,
        f: fixture.format,
        opponent: "Live opponent",
        judge: "Human judge",
      });
  }, []);
  useEffect(() => {
    if (club?.me)
      fields((x) => ({
        ...x,
        name: x.name || club.me.display,
        f:
          x.fixture ||
          location.search.includes("mode=") ||
          sessionStorage.getItem("draft")
            ? x.f
            : club.me.preferred,
      }));
  }, [club]);
  async function shuffle() {
    setBusy(true);
    try {
      const rows = await loadLibrary();
      const m = rows[Math.floor(Math.random() * rows.length)];
      select(m);
      sessionStorage.setItem("choice", JSON.stringify(m));
    } catch {
      tell("Could not reach the motion library.");
    } finally {
      setBusy(false);
    }
  }
  function browse() {
    sessionStorage.setItem(
      "draft",
      JSON.stringify({ ...field, names: roster, fixture: "" }),
    );
    location.assign("/motions");
  }
  function next() {
    if (!field.name.trim()) {
      tell("Enter your display name.");
      return;
    }
    if (
      !s.cloud &&
      (field.opponent === "AI opponent" || field.judge === "AI judge")
    ) {
      tell("Connect the free voice service or choose a human round.");
      return;
    }
    const roleIndex =
      field.f === 0 ? field.side : field.roleIndex * 2 + field.side;
    const names: Record<string, string> = {
      ...roster,
      [roleIndex]: field.name.trim(),
    };
    if (field.f === 0) names[roleIndex + 2] = field.name.trim();
    sessionStorage.setItem(
      "room",
      JSON.stringify({
        ...field,
        selected: field.opponent === "Practice partner" ? undefined : motion,
        names,
        autoTeam:
          field.autoTeam && field.f !== 0 && field.opponent === "AI opponent",
        localAI: s.localVoice,
      }),
    );
    sessionStorage.removeItem("roomId");
    sessionStorage.removeItem("fixture");
    sessionStorage.removeItem("draft");
    location.assign("/room");
  }
  const fixture = !!field.fixture;
  const [preview, setPreview] = useState(false);
  const [connecting, connect] = useState(false);
  const [roster, setRoster] = useState<Record<string, string>>({});
  return (
    <>
      <Intro title="Set up your debate">
        <p>Choose a motion and the people who will take the floor.</p>
      </Intro>
      <main className="wrap prepGrid">
        <section className="panel fields">
          <h3>
            <Users />
            Participants
          </h3>
          <label>
            Display name
            <input
              maxLength={32}
              value={field.name}
              onChange={(e) => update({ name: e.target.value })}
              placeholder="Name in the debate room"
            />
          </label>
          <div className="field">
            Your side
            <div className="toggle">
              {sides.map((v, i) => (
                <button
                  disabled={fixture}
                  key={v}
                  className={field.side === i ? "on" : ""}
                  onClick={() => {
                    update({ side: i });
                    setRoster({});
                  }}
                >
                  {i ? <Scale /> : <Landmark />}
                  {v}
                </button>
              ))}
            </div>
          </div>
          {field.f !== 0 && (
            <label>
              Your speaking role
              <select
                value={field.roleIndex}
                onChange={(e) => {
                  update({ roleIndex: +e.target.value });
                  setRoster({});
                }}
              >
                {order(field.f, field.seconds)
                  .filter(
                    (t) => t.side === field.side && !t.role.includes("reply"),
                  )
                  .map((t, i) => (
                    <option key={t.role} value={i}>
                      {t.role}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {field.f !== 0 && field.opponent === "AI opponent" && (
            <label className="check">
              <input
                type="checkbox"
                checked={field.autoTeam}
                onChange={(e) => update({ autoTeam: e.target.checked })}
              />
              Let AI cover my unassigned team roles
            </label>
          )}
          <label>
            Opponent
            <select
              disabled={fixture}
              value={field.opponent}
              onChange={(e) => {
                update({ opponent: e.target.value });
                setRoster((previous) =>
                  Object.fromEntries(
                    Object.entries(previous).filter(
                      ([k]) =>
                        order(field.f, field.seconds)[+k]?.side === field.side,
                    ),
                  ),
                );
                if (e.target.value === "Practice partner") select(undefined);
              }}
            >
              {[
                "Pass the mic",
                "Live opponent",
                "Practice partner",
                "AI opponent",
              ].map((x) => (
                <option key={x} value={x}>
                  {x}
                  {x.startsWith("AI") && !s.cloud ? " · connect" : ""}
                </option>
              ))}
            </select>
          </label>
          <small>
            {field.opponent === "Live opponent"
              ? "Invite your opponent from the room."
              : field.opponent === "Pass the mic"
                ? "Both benches take turns on this device."
                : field.opponent === "Practice partner"
                  ? "Practice with a scripted voice on a featured motion."
                  : "The AI responds to transcribed speeches."}
          </small>
          <label>
            Judge
            <select
              value={field.judge}
              onChange={(e) => update({ judge: e.target.value })}
            >
              {["Self-review", "Human judge", "AI judge"].map((x) => (
                <option key={x} value={x}>
                  {x}
                  {x.startsWith("AI") && !s.cloud ? " · connect" : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="row spread">
            <h3>
              <BookOpen />
              Format
            </h3>
            <button
              className="plain"
              onClick={() => {
                s.c.f = field.f;
                s.c.seconds = field.seconds;
                rules();
              }}
            >
              Read rules
            </button>
          </div>
          <select
            aria-label="Format"
            value={field.f}
            disabled={fixture}
            onChange={(e) => {
              update({ f: +e.target.value, prep: false, roleIndex: 0 });
              setRoster({});
            }}
          >
            {formats.map((f, i) => (
              <option key={f} value={i}>
                {f}
              </option>
            ))}
          </select>
          {field.f ? (
            <label className="check">
              <input
                type="checkbox"
                checked={field.prep}
                onChange={(e) => update({ prep: e.target.checked })}
              />
              Include {field.f === 1 ? 30 : 15} min of prep
            </label>
          ) : (
            <label>
              Time per speech
              <select
                value={field.seconds}
                onChange={(e) => update({ seconds: Number(e.target.value) })}
              >
                {[60, 120, 180, 300, 420].map((v) => (
                  <option key={v} value={v}>
                    {v / 60} min
                  </option>
                ))}
              </select>
            </label>
          )}
        </section>
        <div>
          <section className="banner setupMotion">
            <div className="eyebrow">
              <BookOpen />
              Round motion
            </div>
            <h2>
              {field.opponent === "Practice partner"
                ? "This House believes that the AI race does more harm than good."
                : motion?.title ||
                  "This House believes that the AI race does more harm than good."}
            </h2>
            <p>
              {field.opponent === "Practice partner"
                ? "DLSU Pre-UADC 2024"
                : motion
                  ? [motion.event, motion.year, motion.style]
                      .filter(Boolean)
                      .join(" · ")
                  : "DLSU Pre-UADC 2024 · Round 2"}
            </p>
            {!fixture && field.opponent !== "Practice partner" && (
              <div className="row">
                <button onClick={browse}>
                  <Search />
                  Browse library
                </button>
                <button
                  className="glass"
                  disabled={randomizing}
                  onClick={shuffle}
                >
                  <Shuffle />
                  {randomizing ? "Loading…" : "Shuffle"}
                </button>
              </div>
            )}
          </section>
          {motion?.info && field.opponent !== "Practice partner" && (
            <details className="panel">
              <summary>Info slide</summary>
              <p>{motion.info}</p>
            </details>
          )}
          <section className="panel setupAI">
            <h3>
              <AudioLines />
              {s.localVoice
                ? "Free AI connected"
                : s.cloud
                  ? "AI connected"
                  : "Voice & judging"}
            </h3>
            <p>
              {s.localVoice
                ? "English speech recognition, local AI judging and two neural voices."
                : "Start IUBDC Voice locally, or connect Gemini AI on the server."}
            </p>
            {s.cloud ? (
              <button
                onClick={async () => {
                  if (preview) {
                    silence();
                    setPreview(false);
                    return;
                  }
                  setPreview(true);
                  try {
                    await say(
                      "Welcome to the chamber. Government, the floor is yours.",
                      true,
                    );
                  } catch {
                    s.tell("Voice preview stopped.");
                  } finally {
                    setPreview(false);
                  }
                }}
              >
                <AudioLines />
                {preview ? "Stop preview" : "Preview judge"}
              </button>
            ) : (
              <button
                disabled={connecting}
                onClick={async () => {
                  connect(true);
                  await s.connect();
                  connect(false);
                }}
              >
                {connecting ? "Connecting…" : "Connect free AI"}
              </button>
            )}
          </section>
          {field.f !== 0 && (
            <details className="panel teamForm">
              <summary>Name the other speakers</summary>
              <small>
                Each bench shares its microphone. You can also choose seats in
                the lobby.
              </small>
              {order(field.f, field.seconds).map(
                (t, i) =>
                  !t.role.includes("reply") &&
                  i !== field.roleIndex * 2 + field.side &&
                  (t.side === field.side ||
                    field.opponent === "Pass the mic") && (
                    <label key={i}>
                      {t.role}
                      <input
                        maxLength={32}
                        value={roster[i] || ""}
                        placeholder="Speaker name"
                        onChange={(e) =>
                          setRoster({
                            ...roster,
                            [i]: e.target.value.trimStart(),
                          })
                        }
                      />
                    </label>
                  ),
              )}
            </details>
          )}
          <section className="panel setupSummary">
            <h3>
              <Clock3 />
              Round overview
            </h3>
            <p>
              {order(field.f, field.seconds).length} speeches ·{" "}
              {order(field.f, field.seconds).reduce(
                (n, x) => n + x.duration,
                0,
              ) / 60}{" "}
              min speaking time
            </p>
            {field.f !== 0 && (
              <small>
                Share one device per bench. The room will cue each speaker.
              </small>
            )}
            {problem && <p role="alert">{problem}</p>}
            {!club?.me ? (
              <a
                className="greenBtn"
                href="/profile?next=setup"
                onClick={() =>
                  sessionStorage.setItem(
                    "draft",
                    JSON.stringify({ ...field, names: roster }),
                  )
                }
              >
                Sign in to host a session
              </a>
            ) : (
              <button className="primary" onClick={next}>
                <Mic />
                Enter debate room
              </button>
            )}
            <small>You can check your devices before the clock starts.</small>
          </section>
        </div>
      </main>
    </>
  );
}

export function Chamber({
  s,
  card,
}: {
  s: Studio;
  card: (n: number) => ReactNode;
}) {
  const [slot, setSlot] = useState(-1);
  const [person, personName] = useState("");
  const scheduled = s.rounds,
    role = s.current;
  const active = s.active || s.phase === "Ready";
  return (
    <div className={"hall " + (s.active ? "inSession" : "")}>
      {slot >= 0 && s.phase === "Lobby" && (
        <dialog
          className="seatDialog"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => setSlot(-1)}
        >
          <form
            className="inner"
            onSubmit={(e) => {
              e.preventDefault();
              s.assign(slot, person);
              setSlot(-1);
            }}
          >
            <div className="row spread">
              <h2>{scheduled[slot].role}</h2>
              <button
                type="button"
                aria-label="Close"
                className="icon"
                onClick={() => setSlot(-1)}
              >
                <X />
              </button>
            </div>
            <label>
              Speaker name
              <input
                autoFocus
                value={person}
                maxLength={32}
                placeholder="Leave empty to release seat"
                onChange={(e) => personName(e.target.value)}
              />
            </label>
            <div className="row">
              {s.canClaimSlot(slot) ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      void s.assign(slot, s.name);
                      setSlot(-1);
                    }}
                  >
                    Take this seat
                  </button>
                  <button className="greenBtn" type="submit">
                    {person.trim() ? "Save speaker" : "Release seat"}
                  </button>
                </>
              ) : (
                <small>
                  This spot is already taken by{" "}
                  {s.slotOwner(slot)?.name || s.ownerOf(slot)}.
                </small>
              )}
            </div>
          </form>
        </dialog>
      )}
      <div className="judgeSeat">
        <Gavel />
        {s.c.judge === "Human judge"
          ? s.judgeOnline
            ? "Judge seated"
            : "Judge invited"
          : s.c.judge === "AI judge"
            ? "Rowan · AI judge"
            : "Self-review"}
      </div>
      {[1, 0].map((side) => (
        <div key={side} className={"bench seat" + side}>
          {card(side)}
          <div className="benchRoles">
            {scheduled.map(
              (turn, i) =>
                turn.side === side &&
                !turn.role.includes("reply") && (
                  <button
                    key={i}
                    disabled={!s.canClaimSlot(i)}
                    title={
                      s.slotOwner(i) &&
                      (!s.myUid || s.slotOwner(i)!.uid !== s.myUid)
                        ? "Taken by " + s.slotOwner(i)!.name
                        : s.canClaimSlot(i)
                          ? "Enroll as " + turn.role
                          : ""
                    }
                    onClick={() => {
                      personName(s.ownerOf(i));
                      setSlot(i);
                    }}
                    className={
                      (active && i === s.i ? "atFloor" : "") +
                      (s.log[i] ? " delivered" : "")
                    }
                  >
                    <span>{s.log[i] ? <Check /> : <UserRound />}</span>
                    <small>
                      {turn.role
                        .replace("Government ", "Gov. ")
                        .replace("Opposition ", "Opp. ")}
                    </small>
                    <b>
                      {s.ownerOf(i) ||
                        (s.isVirtual(i)
                          ? "AI"
                          : s.canClaimSlot(i)
                            ? "+"
                            : "")}
                    </b>
                  </button>
                ),
            )}
          </div>
        </div>
      ))}
      <div className="floorClock">
        <small>
          {s.phase === "Prep"
            ? "Preparation"
            : s.phase === "Complete"
              ? "Round complete"
              : s.phase === "Lobby"
                ? "First speaker"
                : "Speech " + (s.i + 1) + " of " + scheduled.length}
        </small>
        <strong>
          {s.phase === "Preparing"
            ? "…"
            : s.phase === "Complete"
              ? "✓"
              : clock(
                  s.active || s.phase === "Prep" ? s.remaining : role.duration,
                )}
        </strong>
        <span>
          {s.phase === "Complete"
            ? "Review available"
            : s.phase === "Preparing"
              ? s.progress || "Preparing…"
              : role.role}
        </span>
      </div>
    </div>
  );
}
