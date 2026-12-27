"use client";
import Link from "next/link";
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
  MapPin,
  Sparkles,
  Crown,
  Award,
  Medal,
  LogIn,
  LogOut,
  Pencil,
  Megaphone,
  Send as SendIcon,
  Trash2,
  Timer,
  ClipboardCheck,
  Smartphone,
} from "lucide-react";
import { BriefStudio } from "./Brief";
import { SpotlightCard, SpotlightLink, CountUp } from "./ReactBits";
import stats from "./stats.json";
import {
  formats,
  chosen,
  classifyMotion,
  type CatalogueMotion as Motion,
  type Round,
  clock,
  sides,
  order,
  speakerSlots,
  slotTeamIndex,
  teamList,
  teamInfoFor,
} from "./debate";
import { api, say, silence, storage } from "./media";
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
import {
  Directory,
  Account,
  Credentials,
  Avatar,
  Scores,
  MemberProfileModal,
  NotificationBell,
} from "./Community";
import { request } from "./sessionClient";
import { validateGmail } from "./emailValidation";
import { getLocalRecordings, type LocalRecMeta, type Studio } from "./studio";
import { STANDARD_CHECKLIST, type Ballot } from "./score";
import {
  playFollow,
  playUnfollow,
  playClick,
  playBookmark,
  playSuccess,
} from "./sounds";

function LocalRecPlayer({ rec }: { rec: LocalRecMeta }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let alive = true;
    let objUrl = "";
    storage(rec.key)
      .then((blob) => {
        if (alive && blob) {
          objUrl = URL.createObjectURL(blob);
          setUrl(objUrl);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [rec.key]);
  if (!url) return null;
  return (
    <div className="localRecRow">
      <div>
        <strong>{rec.label}</strong>
        <small style={{ display: "block", color: "#51645d" }}>
          Saved free on this device · {Math.max(1, Math.round(rec.bytes / 1024))} KB
        </small>
      </div>
      <audio controls src={url} />
      <a className="plain" href={url} download={rec.label.replace(/\W+/g, "_") + ".webm"}>
        Download
      </a>
    </div>
  );
}

type HistorySession = {
  id: string;
  owner?: string;
  created: string;
  format: number;
  judge: string;
  motion: string;
  speakers: string[];
  ballot?: Ballot;
  state: string;
  turns: number;
  host: string;
  log?: {
    role: string;
    speaker?: string;
    seconds: number;
    text?: string;
    highlights?: { at: number; label: string }[];
  }[];
  verdict?: string;
};

function HistoryFeed({ me }: { me?: Club["me"] }) {
  const [rows, setRows] = useState<HistorySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const t = setTimeout(() => {
      request("archive&history=1&q=" + encodeURIComponent(q))
        .then((res) => {
          if (alive) setRows(res.sessions || []);
        })
        .catch(() => {})
        .finally(() => {
          if (alive) setLoading(false);
        });
    }, 150);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);

  const filtered = onlyMine && me
    ? rows.filter(
        (r) =>
          r.owner === me.uid ||
          (r.speakers || []).some(
            (sp) => sp.toLowerCase() === me.display.toLowerCase(),
          ) ||
          r.judge.toLowerCase() === me.display.toLowerCase(),
      )
    : rows;

  return (
    <div className="fields">
      <div className="panel row spread" style={{ flexWrap: "wrap", gap: 12 }}>
        <div className="searchbox" style={{ flex: "1 1 260px" }}>
          <Search />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search completed debates by motion, speaker, judge, or winner"
            aria-label="Search debate history"
          />
        </div>
        <div className="toggle">
          <button
            type="button"
            className={!onlyMine ? "on" : ""}
            onClick={() => setOnlyMine(false)}
          >
            All completed ({rows.length})
          </button>
          <button
            type="button"
            className={onlyMine ? "on" : ""}
            onClick={() => setOnlyMine(true)}
          >
            My debates
          </button>
        </div>
      </div>

      {loading ? (
        <div className="blank">Loading completed debate history…</div>
      ) : !filtered.length ? (
        <div className="blank">
          <History />
          <h2>No completed debates yet</h2>
          <p>
            Every completed session automatically records its motion, speakers,
            Judge rubric scores, feedback cards, and strong moments here.
          </p>
          <a className="gold" href="/setup">
            Set up a debate
          </a>
        </div>
      ) : (
        filtered.map((r) => {
          const log = Array.isArray(r.log) ? r.log : [];
          const moments = log.flatMap((sp) =>
            (sp.highlights || []).map((h) => ({
              speaker: sp.speaker || sp.role,
              role: sp.role,
              at: h.at,
              label: h.label,
            })),
          );
          const localRecs = getLocalRecordings(r.id);
          return (
            <article className="panel historyCard" key={r.id}>
              <div className="row spread">
                <small>
                  {new Date(r.created).toLocaleString()} · {formats[r.format]} ·
                  Judge: {r.judge || "Human judge"}
                </small>
                <span className="roomBadge">
                  {r.ballot?.winner ? `${r.ballot.winner} won` : r.state}
                </span>
              </div>
              <h2 style={{ margin: 0 }}>{r.motion}</h2>
              {r.speakers?.length > 0 && (
                <small>
                  Speakers: {Array.from(new Set(r.speakers.filter(Boolean))).join(" · ")}
                </small>
              )}

              {r.ballot ? (
                <Scores format={r.format} ballot={r.ballot} />
              ) : r.verdict ? (
                <div className="judgeReasonCard">
                  <small>Judge’s remarks</small>
                  <p>{r.verdict}</p>
                </div>
              ) : null}

              {moments.length > 0 && (
                <div>
                  <small style={{ display: "block", marginBottom: 6, fontWeight: 600 }}>
                    Strong moments &amp; Judge highlights
                  </small>
                  <div className="historyMoments">
                    {moments.map((m, idx) => (
                      <span className="momentChip" key={idx}>
                        <Gavel size={12} />
                        {clock(m.at)} · {m.speaker} · {m.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {localRecs.length > 0 && (
                <div className="fields">
                  <small style={{ fontWeight: 600 }}>
                    Saved recordings on this device (Free local storage)
                  </small>
                  {localRecs.map((rec) => (
                    <LocalRecPlayer key={rec.key} rec={rec} />
                  ))}
                </div>
              )}

              {log.length > 0 && (
                <details>
                  <summary>
                    Speech timeline ({log.length} speech
                    {log.length === 1 ? "" : "es"})
                  </summary>
                  <div className="fields" style={{ marginTop: 8 }}>
                    {log.map((sp, i) => (
                      <div key={i} className="row spread line">
                        <div>
                          <strong>{sp.role}</strong>
                          {sp.speaker && <small> · {sp.speaker}</small>}
                        </div>
                        <small>{clock(sp.seconds)}</small>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </article>
          );
        })
      )}
    </div>
  );
}

export function Brand() {
  return (
    <Link href="/" className="seal" aria-label="IUBDC · IUB Debate Club">
      <img
        src="/iubdc-logo-white.png"
        alt="IUBDC — IUB Debate Club"
        className="brandLogoImg"
        width={100}
        height={40}
      />
    </Link>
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
  const navItems: [string, string][] = me
    ? [
        ["", "Home"],
        ["setup", "Debate room"],
        ["motions", "Motion library"],
        ["tournaments", "Tournaments"],
        ["sessions", "Sessions"],
        ["debaters", "Debaters"],
        ["history", "History"],
      ]
    : [
        ["", "Home"],
        ["motions", "Motion library"],
      ];
  return (
    <header className="mast">
      <div className="wrap">
        <Brand />
        <nav className={open ? "expanded" : ""}>
          {navItems.map(([path, title]) => (
            <Link
              href={"/" + path}
              className={view === path ? "here" : ""}
              key={path}
              onClick={() => set(false)}
            >
              {title}
            </Link>
          ))}
        </nav>
        <div className="row">
          {me ? (
            <>
              <Link className="navroom" href="/setup" onClick={() => set(false)}>
                <Mic />
                Debate room
              </Link>
              <NotificationBell
                myUid={me.uid}
                initialUnread={me.unread_notifications || 0}
              />
              <Link
                className="profileButton"
                aria-label="My profile"
                href="/profile"
                onClick={() => set(false)}
              >
                <Avatar person={me} name={name} fallback={<UserRound />} />
              </Link>
            </>
          ) : (
            <Link
              className="gold navSigninBtn"
              href="/profile"
              onClick={() => set(false)}
            >
              <LogIn size={16} />
              Sign in
            </Link>
          )}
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
export function Foot({ me }: { me?: Club["me"] }) {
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
          <Link href="/motions">
            <LibraryBig size={15} />
            <span>Motion library</span>
          </Link>
          {me && (
            <>
              <Link href="/tournaments">
                <Trophy size={15} />
                <span>Tournaments</span>
              </Link>
              <Link href="/sessions">
                <Users size={15} />
                <span>Live sessions</span>
              </Link>
              <Link href="/debaters">
                <Users size={15} />
                <span>Fellow debaters</span>
              </Link>
            </>
          )}
          <Link href="/profile">
            <UserRound size={15} />
            <span>{me ? "My profile" : "Sign in"}</span>
          </Link>
          <a href="/downloads/IUBDC.apk" download="IUBDC.apk">
            <Smartphone size={15} />
            <span>Android App (.apk)</span>
          </a>
        </div>
      </div>
    </footer>
  );
}
export function Home({ me }: { me?: Club["me"] }) {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (!els.length) return;
    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      els.forEach((el) => el.classList.add("isVisible"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("isVisible");
            io.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -48px 0px", threshold: 0.08 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <>
      <section className="homeHero">
        <div className="homeHeroBg" aria-hidden="true" />
        <div className="wrap homeHeroWrap">
          <div className="homeHeroCopy">
            <div className="homeEyebrow">
              <span className="homeRule" aria-hidden="true" />
              IUBDC · Independent University, Bangladesh
            </div>
            <h1>Take the floor</h1>
            <p className="homeLead">
              Home of Bangladesh’s first Asian Open Champions. Explore 46,000+
              tournament motions, build grounded research briefs, and debate in
              live Judge-led parliamentary chambers.
            </p>
            <div className="homeActions">
              {me ? (
                <>
                  <Link className="gold" href="/motions">
                    <LibraryBig size={17} />
                    Motion library &amp; prep
                  </Link>
                  <Link className="coralBtn" href="/setup">
                    <Mic size={17} />
                    Enter live chamber
                  </Link>
                </>
              ) : (
                <>
                  <Link className="gold" href="/profile">
                    <LogIn size={17} />
                    Sign in to join IUBDC
                  </Link>
                  <Link className="glass" href="/motions">
                    <LibraryBig size={17} />
                    Motion library &amp; prep
                  </Link>
                </>
              )}
            </div>
            <dl className="homeMetrics" aria-label="Club overview">
              <div>
                <dt>Archive motions</dt>
                <dd>
                  <CountUp to={stats.size} separator="," duration={1.1} />
                </dd>
              </div>
              <div>
                <dt>International milestone</dt>
                <dd>UADC Asian Open Champions</dd>
              </div>
              <div>
                <dt>Debate formats</dt>
                <dd>Quick Duel · AP · BP</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <div className="homeCanvas">
        <main className="wrap homeMain">
          {/* Editorial Studio Architecture (Redesigned Workspace) */}
          <section
            className="editorialSection"
            aria-label="How IUBDC debates"
          >
            <div className="sectionHead homeSecHead" data-reveal="">
              <div>
                <span className="homeSecKicker">The Club Platform</span>
                <h2>Built for the parliamentary floor</h2>
              </div>
            </div>

            <SpotlightCard
              as="div"
              theme="dark"
              className="chamberShowcase"
              data-reveal=""
              data-delay="1"
            >
              <div className="chamberShowcaseCopy">
                <span className="showcaseEyebrow">
                  <Gavel size={13} /> Human vs Human · Judge-Led Floor
                </span>
                <h3>Live chambers built around real adjudication</h3>
                <p>
                  Pair up in Asian or British Parliamentary rooms with
                  structured speaker timers, private team prep rooms, POI
                  tracking, and Judge rubric scorecards saved straight to your
                  club history.
                </p>
                {me && (
                  <div className="chamberShowcaseActions">
                    <Link className="coralBtn" href="/setup">
                      Set up a debate
                    </Link>
                    <Link className="glass" href="/history">
                      View round history
                    </Link>
                  </div>
                )}
              </div>
              <div className="chamberFeatureGrid" aria-label="Platform highlights">
                <div className="chamberFeatureCard">
                  <Timer size={18} />
                  <strong>7-min Speeches</strong>
                  <small>Protected first &amp; last minute cues</small>
                </div>
                <div className="chamberFeatureCard">
                  <ClipboardCheck size={18} />
                  <strong>Judge Ballots</strong>
                  <small>Written oral adjudication &amp; scores</small>
                </div>
                <div className="chamberFeatureCard">
                  <Users size={18} />
                  <strong>Sparring Roster</strong>
                  <small>Find free members for practice rounds</small>
                </div>
                <div className="chamberFeatureCard">
                  <Trophy size={18} />
                  <strong>Club Tournaments</strong>
                  <small>Internal tabs and open registration</small>
                </div>
              </div>
            </SpotlightCard>

            <div className="editorialGrid">
              <SpotlightLink
                href="/motions?tab=prep"
                theme="light"
                className="editorialCard editorialHighlight"
                data-reveal=""
                data-delay="1"
              >
                <div className="editorialCardTop">
                  <span className="circleIcon warm">
                    <BookOpen size={20} />
                  </span>
                  <span className="editorialNum">01</span>
                </div>
                <div>
                  <span className="bentoTag warm">Open to All · Research Prep</span>
                  <h3>Motion Library &amp; Research Brief</h3>
                  <p>
                    Search 46,000+ real tournament motions and generate grounded
                    prep briefs with verified Wikipedia history, Wikidata-checked
                    key figures, and structured Gov &amp; Opp cases.
                  </p>
                </div>
                <span className="editorialFootLink">
                  Explore motions &amp; prep <ChevronRight size={15} />
                </span>
              </SpotlightLink>

              <SpotlightCard
                as="article"
                theme="light"
                className="editorialCard"
                data-reveal=""
                data-delay="2"
              >
                <div className="editorialCardTop">
                  <span className="circleIcon">
                    <Trophy size={20} />
                  </span>
                  <span className="editorialNum">02</span>
                </div>
                <div>
                  <span className="bentoTag">Club Competitions</span>
                  <h3>Tournaments &amp; Official Ballots</h3>
                  <p>
                    Register teams for club draws, track brackets, receive
                    standardized tick-checklist or custom Judge rubrics, and
                    build a permanent personal win, loss, and judging record.
                  </p>
                </div>
                <span className="editorialMetaNote">
                  Available to signed-in IUBDC debaters
                </span>
              </SpotlightCard>

              <SpotlightCard
                as="article"
                theme="light"
                className="editorialCard"
                data-reveal=""
                data-delay="3"
              >
                <div className="editorialCardTop">
                  <span className="circleIcon">
                    <Users size={20} />
                  </span>
                  <span className="editorialNum">03</span>
                </div>
                <div>
                  <span className="bentoTag">Debater Community</span>
                  <h3>Follows &amp; Practice Availability</h3>
                  <p>
                    Follow fellow debaters across IUB, publish your weekly free
                    hours for sparring rounds, and receive instant alerts when
                    your network is available to debate.
                  </p>
                </div>
                <span className="editorialMetaNote">
                  Available to signed-in IUBDC debaters
                </span>
              </SpotlightCard>
            </div>
          </section>

          {/* Curated IUBDC Achievements (Important Milestones Only) */}
          <section
            className="achievementsSection"
            aria-label="IUBDC Achievements"
          >
            <div className="sectionHead homeSecHead" data-reveal="">
              <div>
                <span className="homeSecKicker">Legacy &amp; Recognition</span>
                <h2>IUBDC Achievements</h2>
                <p className="achieveSubtitle">
                  Landmark national and international titles representing
                  Independent University, Bangladesh.
                </p>
              </div>
            </div>

            <div className="achieveGroup">
              <div className="achieveGroupHead" data-reveal="">
                <span className="achieveGroupPill intl">
                  <Globe size={13} /> International Recognition
                </span>
              </div>
              <div className="achieveGrid">
                <SpotlightCard
                  as="article"
                  theme="dark"
                  className="achieveCard achieveIntl"
                  data-reveal=""
                  data-delay="1"
                >
                  <div className="achieveTop">
                    <span className="circleIcon goldRing">
                      <Crown size={22} />
                    </span>
                    <span className="achieveYear dark">2018 · Bandung, Indonesia</span>
                  </div>
                  <h3>United Asian Debate Championship (UADC)</h3>
                  <p className="achieveAward">Asian Open Champions</p>
                  <p className="achieveDesc">
                    Became the <strong>first institution from Bangladesh</strong>{" "}
                    ever to win the Asian Open Championship title — a historic
                    defining milestone for the national debating community.
                  </p>
                </SpotlightCard>

                <SpotlightCard
                  as="article"
                  theme="dark"
                  className="achieveCard achieveIntl"
                  data-reveal=""
                  data-delay="2"
                >
                  <div className="achieveTop">
                    <span className="circleIcon goldRing">
                      <Globe size={22} />
                    </span>
                    <span className="achieveYear dark">2024 · 300+ Global Teams</span>
                  </div>
                  <h3>World University Debate Championship (WUDC)</h3>
                  <p className="achieveAward">ESL Quarterfinalists</p>
                  <p className="achieveDesc">
                    Ahmad Tousif Jami &amp; Zobayer Ahmed advanced to the global
                    ESL Quarterfinals, defeating Princeton, Columbia, Waterloo,
                    Macquarie, and Victoria University of Wellington.
                  </p>
                </SpotlightCard>
              </div>
            </div>

            <div className="achieveGroup">
              <div className="achieveGroupHead" data-reveal="">
                <span className="achieveGroupPill natl">
                  <Award size={13} /> National Recognition
                </span>
              </div>
              <div className="achieveGrid">
                <SpotlightCard
                  as="article"
                  theme="light"
                  className="achieveCard achieveNatl"
                  data-reveal=""
                  data-delay="1"
                >
                  <div className="achieveTop">
                    <span className="circleIcon forestRing">
                      <Award size={22} />
                    </span>
                    <span className="achieveYear">2022 · Nationals</span>
                  </div>
                  <h3>Bangladesh Debating Council Nationals</h3>
                  <p className="achieveAward">
                    National Champions · Best Speaker &amp; Finals Best Speaker
                  </p>
                  <p className="achieveDesc">
                    Ahmad Tousif Jami &amp; Wasi Chowdhury defeated BRAC
                    University, IBA (DU), and NSU, with Jami sweeping both
                    Tournament and Final Round Best Speaker honors.
                  </p>
                </SpotlightCard>

                <SpotlightCard
                  as="article"
                  theme="light"
                  className="achieveCard achieveNatl"
                  data-reveal=""
                  data-delay="2"
                >
                  <div className="achieveTop">
                    <span className="circleIcon forestRing">
                      <Medal size={22} />
                    </span>
                    <span className="achieveYear">2025 · Inter-Varsity</span>
                  </div>
                  <h3>BUTEX Entwine 3.0</h3>
                  <p className="achieveAward">
                    National Runner-Up · 4th Best Speaker
                  </p>
                  <p className="achieveDesc">
                    Aarham Ferdous Khan &amp; Senin Chowdhury (4th Best Speaker)
                    reached the grand final, building on IUBDC’s consistent
                    national finals record.
                  </p>
                </SpotlightCard>
              </div>
            </div>
          </section>

          {/* Explore by Topic (Fitted Circular Medallions) */}
          <section
            className="topicSection"
            aria-label="Explore motions by topic"
          >
            <div className="spread row sectionHead homeSecHead" data-reveal="">
              <div>
                <span className="homeSecKicker">Archive</span>
                <h2>Explore by topic</h2>
              </div>
              <Link href="/motions">
                Browse all {count(stats.size)} motions{" "}
                <ChevronRight size={16} />
              </Link>
            </div>
            <div className="topics homeTopics">
              {themes.map((title, i) => (
                <Link
                  key={title}
                  href={"/motions?topic=" + encodeURIComponent(title)}
                  data-reveal=""
                  data-delay={String((i % 4) + 1)}
                >
                  <span className="topicArtBox" aria-hidden="true">
                    <span className={"drawing art" + i} />
                  </span>
                  <div className="topicCardFoot">
                    <div>
                      <h3>{title}</h3>
                      <small>
                        {count(
                          (stats.topics as Record<string, number>)[title] || 0,
                        )}{" "}
                        motions
                      </small>
                    </div>
                    <ChevronRight size={17} />
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </main>
      </div>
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
export function Library({ club }: { club?: Club }) {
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
  const [libTab, setLibTab] = useState<"browse" | "prep">("browse");
  const [briefSeed, setBriefSeed] = useState<{
    motion: string;
    info?: string;
    format?: number;
    auto?: boolean;
    seq: number;
  }>();
  const q = useDeferredValue(name);
  function openBrief(m: { title: string; info?: string; style?: string }, auto = true) {
    const fmt = m.style?.toLowerCase().includes("british") ? 2 : 1;
    select(undefined);
    setLibTab("prep");
    setBriefSeed((prev) => ({
      motion: m.title,
      info: m.info || "",
      format: fmt,
      auto,
      seq: (prev?.seq || 0) + 1,
    }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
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
    if (params.get("tab") === "prep") {
      setLibTab("prep");
      const mParam = params.get("motion") || "";
      const infoParam = params.get("info") || "";
      const fmtParam = params.get("format");
      if (mParam) {
        setBriefSeed({
          motion: mParam,
          info: infoParam,
          format:
            fmtParam === "0" || fmtParam === "1" || fmtParam === "2"
              ? Number(fmtParam)
              : 1,
          auto: params.get("auto") === "1",
          seq: 1,
        });
      }
    }
    save(getSaved());
    load();
  }, []);
  const hasSearch = q.trim().length > 0;
  const index = useMemo(
    () =>
      hasSearch
        ? list.map((m) =>
            short(
              [
                m.title,
                m.event,
                m.place,
                m.round,
                m.tags.join(" "),
                m.kind,
              ].join(" "),
            ),
          )
        : [],
    [list, hasSearch],
  );
  const facets = useMemo(() => {
    const yearMap = new Map<string, number>();
    const styleMap = new Map<string, number>();
    const kindMap = new Map<string, number>();
    const levelMap = new Map<string, number>();
    for (const row of list) {
      if (row.year && row.year.length < 50)
        yearMap.set(row.year, (yearMap.get(row.year) || 0) + 1);
      if (row.style && row.style.length < 50)
        styleMap.set(row.style, (styleMap.get(row.style) || 0) + 1);
      if (row.kind && row.kind.length < 50)
        kindMap.set(row.kind, (kindMap.get(row.kind) || 0) + 1);
      if (row.level && row.level.length < 50)
        levelMap.set(row.level, (levelMap.get(row.level) || 0) + 1);
    }
    const pick = (m: Map<string, number>, min: number) =>
      Array.from(m.keys())
        .filter((s) => m.get(s)! >= min)
        .sort();
    return {
      topic: Object.keys(stats.topics).sort(),
      style: pick(styleMap, 3),
      year: Array.from(yearMap.keys())
        .filter((s) => /^\d{4}$/.test(s))
        .sort()
        .reverse(),
      level: pick(levelMap, 3),
      kind: pick(kindMap, 3),
      source: ["HelloMotions", "DebateData"],
    };
  }, [list]);
  const result = useMemo(() => {
    const words = hasSearch ? short(q).split(" ").filter(Boolean) : [],
      f = filters,
      book = f.saved ? new Set(saved) : null;
    const out = list.filter(
      (m, i) =>
        (!book || book.has(m.id)) &&
        (!f.topic || m.tags.includes(f.topic)) &&
        (!f.style || m.style === f.style) &&
        (!f.year || m.year === f.year) &&
        (!f.level || m.level === f.level) &&
        (!f.kind || m.kind === f.kind) &&
        (!f.source || (f.source === "HelloMotions" ? m.hello : m.dd)) &&
        (!words.length || words.every((w) => index[i].includes(w))),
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
    if (!club?.me) {
      sessionStorage.setItem("choice", JSON.stringify(m));
      location.assign("/profile?next=%2Fsetup");
      return;
    }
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
        onClick={() => {
          const wasSaved = saved.includes(m.id);
          if (wasSaved) playClick();
          else playBookmark();
          save(toggleSaved(m.id));
        }}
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
        <div className="libModeTabs" role="tablist" aria-label="Motion library mode">
          <button
            type="button"
            role="tab"
            aria-selected={libTab === "browse"}
            className={libTab === "browse" ? "active" : ""}
            onClick={() => {
              playClick();
              setLibTab("browse");
            }}
          >
            <LibraryBig size={16} />
            Browse archive ({count(stats.size)})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={libTab === "prep"}
            className={libTab === "prep" ? "active" : ""}
            onClick={() => {
              playClick();
              setLibTab("prep");
            }}
          >
            <Sparkles size={16} />
            Prep a motion (Research brief)
          </button>
        </div>
        {libTab === "browse" && (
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
              onClick={() => {
                playClick();
                select(result[Math.floor(Math.random() * result.length)]);
              }}
            >
              <Shuffle />
              Shuffle motion
            </button>
          </div>
        )}
      </Intro>
      {libTab === "prep" ? (
        <main className="wrap briefWrap">
          <BriefStudio
            archive={list}
            signedIn={!!club?.me}
            canRefresh={
              club?.me?.role === "admin" || club?.me?.role === "super"
            }
            seed={briefSeed}
            onPickMotion={(r) => openBrief({ title: r.title, info: r.info }, true)}
          />
        </main>
      ) : (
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
                <div className="row motionRowActions">
                  <button
                    className="plain briefLinkBtn"
                    onClick={() => openBrief(m, true)}
                  >
                    <Sparkles size={14} />
                    Research brief
                  </button>
                  <button className="plain use" onClick={() => choose(m)}>
                    {event
                      ? "Choose for draw"
                      : club?.me
                        ? "Use motion"
                        : "Sign in to debate"}
                  </button>
                </div>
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
      )}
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
              <button onClick={() => openBrief(details, true)}>
                <Sparkles size={16} />
                Research brief
              </button>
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
export type AvailabilitySlot = {
  day: string;
  from: string;
  to: string;
  note: string;
};
export type FellowDebater = {
  uid: string;
  display: string;
  handle: string;
  club: string;
  bio: string;
  preferred: number;
  role: string;
  availability: AvailabilitySlot[];
  has_avatar?: boolean;
  avatar_v?: number;
  online: boolean;
  followers_count: number;
  following_count: number;
  sessions_count?: number;
  judged_count?: number;
  is_following: boolean;
};
export type MyDebateEntry = {
  id: string;
  motion: string;
  format: number;
  created: string;
  role: "debater" | "judge";
  team: string;
  roles: string[];
  outcome: "won" | "lost" | "judged" | "pending";
  winner: string;
  myScore: number | null;
  teamFeedback: string;
  judgeReason: string;
  judgeName: string;
  checked: string[];
  highlights: { at: number; label: string; role: string }[];
  ballot?: Ballot;
};
export type MyRecord = {
  sessionsJoined: number;
  debated: number;
  judged: number;
  wins: number;
  losses: number;
  recent: MyDebateEntry[];
};
export type ClubAnnouncement = {
  id: string;
  title: string;
  body: string;
  created: string;
  recipients: number;
  actor_uid: string | null;
  actor_display: string;
  actor_role: string;
};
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
    created?: string;
    logins: number;
    last_login: string;
    hosted: number;
    has_avatar?: boolean;
    avatar_v?: number;
    reset_requested?: boolean;
    availability?: AvailabilitySlot[];
    followers_count?: number;
    following_count?: number;
    unread_notifications?: number;
  };
  people: Club["me"][];
  fellows?: FellowDebater[];
  announcements?: ClubAnnouncement[];
  myRecord?: MyRecord | null;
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
const WEEK_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
function fmt12(hhmm: string) {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${mStr || "00"} ${ampm}`;
}

function AvailabilitySection({
  slots,
  followersCount = 0,
  busy,
  onSave,
}: {
  slots: AvailabilitySlot[];
  followersCount?: number;
  busy: boolean;
  onSave: (next: AvailabilitySlot[]) => Promise<boolean | void>;
}) {
  const [list, setList] = useState<AvailabilitySlot[]>(slots);
  const [day, setDay] = useState<string>("Mon");
  const [from, setFrom] = useState("18:00");
  const [to, setTo] = useState("21:00");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    setList(slots);
  }, [slots]);

  function addSlot() {
    setMsg("");
    if (!from || !to || from >= to) {
      setMsg("End time must be later than start time.");
      return;
    }
    if (list.length >= 10) {
      setMsg("You can list up to 10 free time slots.");
      return;
    }
    const prev = list;
    const next = [...list, { day, from, to, note: note.trim().slice(0, 80) }];
    setList(next);
    setNote("");
    void onSave(next).then((ok) => {
      if (ok === false) {
        setList(prev);
        setMsg("Could not save free time. Please try again.");
      } else {
        playSuccess();
        setMsg(
          followersCount > 0
            ? `Free time saved — your ${followersCount} follower${followersCount === 1 ? "" : "s"} have been notified.`
            : "Free time saved. Anyone who follows you will be notified of your available times.",
        );
      }
    });
  }

  function removeSlot(idx: number) {
    const prev = list;
    const next = list.filter((_, i) => i !== idx);
    setList(next);
    void onSave(next).then((ok) => {
      if (ok === false) {
        setList(prev);
        setMsg("Could not update free time. Please try again.");
      } else {
        playUnfollow();
        setMsg("Updated.");
      }
    });
  }

  return (
    <section className="panel fields">
      <div className="row spread">
        <h3>
          <Clock3 size={18} /> My Free &amp; Available Times
        </h3>
        <small>{list.length} / 10 slots</small>
      </div>
      <small>
        Share when you are free to debate so fellow debaters can find and reach
        you for practice rounds.
      </small>
      {list.length > 0 ? (
        <div className="availList">
          {list.map((sl, i) => (
            <div key={i} className="availChip">
              <span>
                <strong>{sl.day}</strong> · {fmt12(sl.from)} – {fmt12(sl.to)}
                {sl.note ? ` · ${sl.note}` : ""}
              </span>
              <button
                type="button"
                className="plain danger"
                aria-label="Remove time slot"
                disabled={busy}
                onClick={() => removeSlot(i)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      ) : (
        <small style={{ color: "#64748b" }}>
          No free times added yet. Add a day and time range below.
        </small>
      )}
      <div className="availForm">
        <label>
          Day
          <select value={day} onChange={(e) => setDay(e.target.value)}>
            {WEEK_DAYS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <input
            type="time"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          To
          <input
            type="time"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <label className="availNoteField">
          Note (optional)
          <input
            type="text"
            maxLength={80}
            value={note}
            placeholder="e.g. Open for AP / BP practice"
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="greenBtn"
          disabled={busy}
          onClick={addSlot}
        >
          <Plus size={15} /> Add free time
        </button>
      </div>
      {msg && <small role="status">{msg}</small>}
    </section>
  );
}

function MyRecordSection({ record }: { record?: MyRecord | null }) {
  const [filter, setFilter] = useState<
    "all" | "debater" | "judge" | "won" | "lost"
  >("all");
  const checklistLabels = new Map<string, string>(
    STANDARD_CHECKLIST.map((x) => [x.id, x.label]),
  );
  const items = record?.recent || [];
  const visible = items.filter((item) => {
    if (filter === "debater") return item.role === "debater";
    if (filter === "judge") return item.role === "judge";
    if (filter === "won") return item.outcome === "won";
    if (filter === "lost") return item.outcome === "lost";
    return true;
  });

  return (
    <section className="panel fields">
      <div className="row spread" style={{ flexWrap: "wrap", gap: 10 }}>
        <h3>
          <Trophy size={18} /> My Debate Record &amp; Feedbacks
        </h3>
        <div className="toggle">
          <button
            type="button"
            className={filter === "all" ? "on" : ""}
            onClick={() => setFilter("all")}
          >
            All ({items.length})
          </button>
          <button
            type="button"
            className={filter === "debater" ? "on" : ""}
            onClick={() => setFilter("debater")}
          >
            Debated ({record?.debated || 0})
          </button>
          <button
            type="button"
            className={filter === "judge" ? "on" : ""}
            onClick={() => setFilter("judge")}
          >
            Judged ({record?.judged || 0})
          </button>
          <button
            type="button"
            className={filter === "won" ? "on" : ""}
            onClick={() => setFilter("won")}
          >
            Won ({record?.wins || 0})
          </button>
          <button
            type="button"
            className={filter === "lost" ? "on" : ""}
            onClick={() => setFilter("lost")}
          >
            Lost ({record?.losses || 0})
          </button>
        </div>
      </div>

      {!visible.length ? (
        <small>
          No sessions in this category yet. Join a debate or judge a round from{" "}
          <Link href="/sessions">Debate Sessions</Link> to build your track
          record and receive Judge feedback here.
        </small>
      ) : (
        <div className="fields">
          {visible.map((item) => (
            <article key={item.id} className="recordCard">
              <div className="row spread" style={{ flexWrap: "wrap", gap: 8 }}>
                <small>
                  {new Date(item.created).toLocaleString()} ·{" "}
                  {formats[item.format]} ·{" "}
                  {item.role === "judge"
                    ? "You judged"
                    : `${item.team}${item.roles.length ? " (" + item.roles.join(", ") + ")" : ""}`}
                </small>
                <div className="row" style={{ gap: 6 }}>
                  {item.myScore !== null && (
                    <span className="roomBadge">{item.myScore} pts</span>
                  )}
                  <span className={"outcomePill " + item.outcome}>
                    {item.outcome === "won"
                      ? "Won"
                      : item.outcome === "lost"
                        ? "Lost"
                        : item.outcome === "judged"
                          ? "Judged"
                          : "In progress"}
                  </span>
                </div>
              </div>
              <h4 style={{ margin: 0 }}>{item.motion}</h4>
              <small style={{ color: "#51645d" }}>
                Judge: {item.judgeName}
                {item.winner ? ` · Winner: ${item.winner}` : ""}
              </small>

              {item.checked.length > 0 && (
                <div className="tickBadges">
                  {item.checked.map((id) => (
                    <span key={id} className="tickBadge">
                      ✓ {checklistLabels.get(id) || id}
                    </span>
                  ))}
                </div>
              )}

              {item.teamFeedback && (
                <div className="judgeReasonCard">
                  <small>Judge’s feedback for {item.team}</small>
                  <p>{item.teamFeedback}</p>
                </div>
              )}

              {item.judgeReason && (
                <div className="judgeReasonCard">
                  <small>
                    {item.role === "judge"
                      ? "Your verdict & remarks"
                      : "Judge’s overall remarks"}
                  </small>
                  <p>{item.judgeReason}</p>
                </div>
              )}

              {item.highlights.length > 0 && (
                <div className="historyMoments">
                  {item.highlights.map((h, i) => (
                    <span key={i} className="momentChip">
                      <Gavel size={12} />
                      {clock(h.at)} · {h.label}
                    </span>
                  ))}
                </div>
              )}

              {item.ballot && (
                <details>
                  <summary>View full scorecard</summary>
                  <div style={{ marginTop: 8 }}>
                    <Scores format={item.format} ballot={item.ballot} />
                  </div>
                </details>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function FellowDebatersSection({
  fellows,
  myUid,
  busy,
  onFollow,
}: {
  fellows: FellowDebater[];
  myUid?: string;
  busy: boolean;
  onFollow: (targetUid: string, follow: boolean) => Promise<boolean | void>;
}) {
  const [term, setTerm] = useState("");
  const [tab, setTab] = useState<"all" | "following" | "free" | "online">("all");
  const [viewUid, setViewUid] = useState("");
  const q = term.trim().toLowerCase();
  const visible = fellows.filter((f) => {
    if (tab === "following" && !f.is_following) return false;
    if (tab === "free" && !(f.availability && f.availability.length > 0))
      return false;
    if (tab === "online" && !f.online) return false;
    if (!q) return true;
    const availText = (f.availability || [])
      .map((a) => `${a.day} ${a.note}`)
      .join(" ");
    return [f.display, f.handle, f.club, f.bio, availText]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  const todayFollowedFree = useMemo(() => {
    const now = new Date();
    const today = WEEK_DAYS[now.getDay()];
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes(),
    ).padStart(2, "0")}`;
    return fellows
      .filter((f) => f.is_following)
      .map((f) => {
        const slots = (f.availability || []).filter((s) => s.day === today);
        if (!slots.length) return null;
        const freeNow = slots.some((s) => hhmm >= s.from && hhmm <= s.to);
        return { ...f, todaySlots: slots, freeNow };
      })
      .filter(Boolean) as (FellowDebater & {
      todaySlots: AvailabilitySlot[];
      freeNow: boolean;
    })[];
  }, [fellows]);

  const onlineCount = fellows.filter((f) => f.online).length;
  const followingCount = fellows.filter((f) => f.is_following).length;
  const withFreeCount = fellows.filter(
    (f) => f.availability && f.availability.length > 0,
  ).length;

  return (
    <div className="fields debatersPage">
      <div className="debatersStats">
        {[
          ["Club debaters", fellows.length],
          ["Online now", onlineCount],
          ["Following", followingCount],
          ["Posted free times", withFreeCount],
        ].map(([label, n]) => (
          <div key={String(label)} className="panel debatersStatCard">
            <strong>{n}</strong>
            <small>{label}</small>
          </div>
        ))}
      </div>

      {todayFollowedFree.length > 0 && (
        <div className="freeTodayBanner" role="status">
          <small className="freeTodayHeading">
            <Clock3 size={14} /> Debaters you follow who are free today
          </small>
          <div className="freeTodayChips">
            {todayFollowedFree.map((f) => (
              <button
                key={f.uid}
                type="button"
                className="freeTodayChip"
                onClick={() => {
                  playClick();
                  setViewUid(f.uid);
                }}
              >
                <strong>{f.display}</strong>
                <span>
                  {f.todaySlots
                    .map((sl) => `${fmt12(sl.from)}–${fmt12(sl.to)}`)
                    .join(", ")}
                </span>
                {f.freeNow && <em className="freeNowPill now">Free now</em>}
              </button>
            ))}
          </div>
        </div>
      )}

      <section id="fellows" className="panel fields">
        <div className="row spread" style={{ flexWrap: "wrap", gap: 10 }}>
          <h3>
            <Users size={18} /> Directory ({visible.length})
          </h3>
          <div className="toggle">
            <button
              type="button"
              className={tab === "all" ? "on" : ""}
              onClick={() => {
                playClick();
                setTab("all");
              }}
            >
              All
            </button>
            <button
              type="button"
              className={tab === "following" ? "on" : ""}
              onClick={() => {
                playClick();
                setTab("following");
              }}
            >
              Following ({followingCount})
            </button>
            <button
              type="button"
              className={tab === "free" ? "on" : ""}
              onClick={() => {
                playClick();
                setTab("free");
              }}
            >
              Free times
            </button>
            <button
              type="button"
              className={tab === "online" ? "on" : ""}
              onClick={() => {
                playClick();
                setTab("online");
              }}
            >
              Online ({onlineCount})
            </button>
          </div>
        </div>
        <div className="searchbox">
          <Search />
          <input
            type="search"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Search debaters by name, @username, club, or free day (e.g. Mon)"
            aria-label="Search fellow debaters"
          />
        </div>
        {!visible.length ? (
          <small>No matching debaters found.</small>
        ) : (
          <div className="debaterGrid">
            {visible.map((f) => (
              <article key={f.uid} className="debaterCard">
                <button
                  type="button"
                  className="debaterNameBtn"
                  onClick={() => {
                    playClick();
                    setViewUid(f.uid);
                  }}
                  title={`View ${f.display}'s profile & stats`}
                >
                  <span className="directoryAvatar">
                    <Avatar person={f} name={f.display} />
                  </span>
                  <div className="debaterIdentityText">
                    <strong>
                      <span className="debaterDisplayName">{f.display}</span>
                      {f.online && (
                        <span
                          className="speakDot"
                          title="Online now"
                          style={{ marginLeft: 6 }}
                        />
                      )}
                    </strong>
                    <small className="debaterHandleLine">
                      @{f.handle} · {f.club || "IUBDC"} · {formats[f.preferred]}
                    </small>
                  </div>
                </button>
                <div className="debaterQuickStats">
                  <span>
                    <strong>{f.followers_count}</strong> follower
                    {f.followers_count === 1 ? "" : "s"}
                  </span>
                  <span>
                    <strong>{f.following_count}</strong> following
                  </span>
                  <span>
                    <strong>{f.sessions_count || 0}</strong> debate
                    {(f.sessions_count || 0) === 1 ? "" : "s"}
                  </span>
                  {(f.judged_count || 0) > 0 && (
                    <span>
                      <strong>{f.judged_count}</strong> judged
                    </span>
                  )}
                </div>
                {f.bio && <p className="debaterBio">{f.bio}</p>}
                {f.availability && f.availability.length > 0 ? (
                  <div className="availList">
                    {f.availability.map((sl, idx) => (
                      <span key={idx} className="availTag">
                        <Clock3 size={11} />
                        <strong>{sl.day}</strong> {fmt12(sl.from)}–
                        {fmt12(sl.to)}
                        {sl.note ? ` · ${sl.note}` : ""}
                      </span>
                    ))}
                  </div>
                ) : (
                  <small style={{ color: "#64748b" }}>
                    No free schedule posted yet
                  </small>
                )}
                <div className="debaterCardFooter">
                  <button
                    type="button"
                    className="plain debaterProfileBtn"
                    onClick={() => {
                      playClick();
                      setViewUid(f.uid);
                    }}
                  >
                    View profile
                  </button>
                  <button
                    type="button"
                    className={
                      f.is_following
                        ? "plain debaterFollowBtn following"
                        : "greenBtn debaterFollowBtn"
                    }
                    disabled={busy}
                    onClick={() => {
                      if (f.is_following) playUnfollow();
                      else playFollow();
                      void onFollow(f.uid, !f.is_following);
                    }}
                  >
                    {f.is_following ? "Following" : "Follow"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      {viewUid && (
        <MemberProfileModal
          uid={viewUid}
          myUid={myUid}
          onClose={() => setViewUid("")}
          onFollow={onFollow}
        />
      )}
    </div>
  );
}

function AnnouncementSection({
  me,
  announcements,
  onRefresh,
  onDelete,
}: {
  me: Club["me"];
  announcements: ClubAnnouncement[];
  onRefresh: () => Promise<boolean | void>;
  onDelete: (id: string) => Promise<boolean | void>;
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<"all" | "members" | "admins">("all");
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [status, setStatus] = useState<{ ok?: boolean; text: string } | null>(
    null,
  );
  const root = me.role === "super";

  async function publish(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      setStatus({ text: "Enter both an announcement title and message." });
      return;
    }
    setSending(true);
    setStatus(null);
    try {
      const res = await request("club", {
        action: "announce",
        title: title.trim(),
        body: body.trim(),
        audience,
      });
      setTitle("");
      setBody("");
      playSuccess();
      setStatus({
        ok: true,
        text: `Announcement delivered to ${res.sent} member${res.sent === 1 ? "" : "s"}' notification bar.`,
      });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("iubdc:notifications"));
      }
      await onRefresh();
    } catch (err) {
      setStatus({
        text:
          err instanceof Error ? err.message : "Could not send announcement.",
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="panel fields announceCard">
      <div className="row spread" style={{ flexWrap: "wrap", gap: 8 }}>
        <h3>
          <Megaphone size={18} /> Post Club Announcement
        </h3>
        <span className="roomBadge live">Instant notification</span>
      </div>
      <small>
        Broadcast an official IUBDC announcement directly to members&apos;
        notification bell with an instant alert sound.
      </small>
      <form className="fields" onSubmit={publish}>
        <div className="announceFormGrid">
          <label>
            Announcement title
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setStatus(null);
              }}
              maxLength={120}
              placeholder="e.g. Practice session tonight at 8:00 PM"
              required
            />
          </label>
          <label>
            Recipients
            <select
              value={audience}
              onChange={(e) =>
                setAudience(e.target.value as "all" | "members" | "admins")
              }
            >
              <option value="all">All club members</option>
              <option value="members">Debaters only</option>
              <option value="admins">Admins &amp; Super admin</option>
            </select>
          </label>
        </div>
        <label>
          Message
          <textarea
            rows={3}
            maxLength={1200}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setStatus(null);
            }}
            placeholder="Write the announcement details, room link, schedule, or tournament notice…"
            required
          />
        </label>
        {status && (
          <p
            role={status.ok ? "status" : "alert"}
            className={status.ok ? "announceOk" : "danger"}
            style={{ margin: 0 }}
          >
            {status.text}
          </p>
        )}
        <div className="row spread" style={{ flexWrap: "wrap", gap: 10 }}>
          <small>
            Signed as <strong>{me.display}</strong> (
            {root ? "Super admin" : "Admin"})
          </small>
          <button type="submit" className="greenBtn" disabled={sending}>
            <SendIcon size={15} />
            {sending ? "Sending…" : "Send announcement"}
          </button>
        </div>
      </form>

      {announcements.length > 0 && (
        <div className="announceHistory">
          <small className="announceHistoryHead">
            Recent announcements ({announcements.length})
          </small>
          <div className="announceHistoryList">
            {announcements.map((a) => {
              const canRemove = root || a.actor_uid === me.uid;
              return (
                <article key={a.id} className="announceHistoryItem">
                  <div className="row spread" style={{ gap: 8, alignItems: "flex-start" }}>
                    <div style={{ minWidth: 0 }}>
                      <strong>{a.title}</strong>
                      <small style={{ display: "block" }}>
                        {a.actor_display} (
                        {a.actor_role === "super" ? "Super admin" : "Admin"}) ·{" "}
                        {a.recipients} recipient{a.recipients === 1 ? "" : "s"}{" "}
                        · {new Date(a.created).toLocaleString()}
                      </small>
                    </div>
                    {canRemove && (
                      <button
                        type="button"
                        className="plain danger announceDelBtn"
                        disabled={deletingId === a.id}
                        aria-label={"Delete announcement " + a.title}
                        title="Remove announcement from all members' notification bars"
                        onClick={async () => {
                          if (
                            !confirm(
                              "Remove this announcement from every member's notification bar?",
                            )
                          )
                            return;
                          setDeletingId(a.id);
                          try {
                            await onDelete(a.id);
                            if (typeof window !== "undefined") {
                              window.dispatchEvent(
                                new Event("iubdc:notifications"),
                              );
                            }
                          } finally {
                            setDeletingId("");
                          }
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <p>{a.body}</p>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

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
  async function send(data: any): Promise<boolean> {
    wait(true);
    tell("");
    try {
      const c = await api("club", {
        ...data,
        directory: view === "profile",
        community: view === "profile" || view === "debaters",
        tournaments: view === "tournaments" || view === "profile",
      });
      setClub(c);
      create(false);
      editProfile(false);
      if (data.action === "profile") {
        playSuccess();
        s.name = c.me.display;
        localStorage.setItem("alias", s.name);
        s.draw();
      } else if (data.action === "register") {
        playSuccess();
      }
      return true;
    } catch (e) {
      tell(e instanceof Error ? e.message : "Could not save.");
      return false;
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
            : view === "debaters"
              ? "Fellow debaters"
              : view === "profile"
                ? "My profile"
                : "Tournaments"
        }
      >
        <p>
          {view === "history"
            ? "Completed debate track record, Judge scorecards, feedback remarks, and free local recordings"
            : view === "debaters"
              ? "Explore IUBDC debaters, view stats & free practice times, and follow sparring partners"
              : view === "profile"
                ? `${name} · ${me?.role === "super" ? "Super admin" : admin ? "Administrator" : "Debater"}`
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
          <HistoryFeed me={me} />
        ) : !club || (!me && (view === "profile" || view === "debaters")) ? (
          <Account />
        ) : view === "debaters" && me ? (
          <FellowDebatersSection
            fellows={club.fellows || []}
            myUid={me.uid}
            busy={busy}
            onFollow={(targetUid, follow) =>
              send({ action: "follow", targetUid, follow })
            }
          />
        ) : view === "profile" && me ? (
          <div className="profileShell">
            {/* 1. Profile Hero Card */}
            <section className="panel profileHeroCard">
              <div className="profileHeroTop">
                <div className="profileHeroIdentity">
                  <span className="monogram profileHeroAvatar">
                    <Avatar person={me} name={name} />
                  </span>
                  <div className="profileHeroInfo">
                    <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                      <h2>{name}</h2>
                      <span className={"rolePill " + me.role}>
                        {me.role === "super"
                          ? "Super admin"
                          : admin
                            ? "Administrator"
                            : "Debater"}
                      </span>
                    </div>
                    <small className="profileHeroSub">
                      @{me.handle} · {me.club || "Independent"} ·{" "}
                      {formats[me.preferred]}
                      {me.email ? " · " + me.email : ""}
                    </small>
                    <div className="profileHeroPills">
                      <span>
                        <strong>{me.followers_count || 0}</strong> followers
                      </span>
                      <span>
                        <strong>{me.following_count || 0}</strong> following
                      </span>
                      <span>
                        <strong>{(me.availability || []).length}</strong> free
                        slot{(me.availability || []).length === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="profileHeroActions">
                  <button
                    type="button"
                    className={edit ? "plain" : "greenBtn"}
                    onClick={() => {
                      playClick();
                      editProfile(!edit);
                    }}
                  >
                    <Pencil size={15} />
                    {edit ? "Close editor" : "Edit profile"}
                  </button>
                  <Link className="profileActionLink" href="/debaters">
                    <Users size={15} />
                    Debaters
                  </Link>
                  <button
                    type="button"
                    className="plain danger"
                    onClick={async () => {
                      await request("account", { action: "logout" });
                      localStorage.removeItem("alias");
                      location.assign("/profile");
                    }}
                  >
                    <LogOut size={15} />
                    Sign out
                  </button>
                </div>
              </div>
              {me.bio && <p className="profileHeroBio">{me.bio}</p>}
              {!me.email && (
                <p className="err profileEmailWarn" role="status">
                  Add your Gmail or .edu email in Edit profile so IUBDC can send
                  you club notifications and password resets.
                </p>
              )}
            </section>

            {/* 2. Collapsible 2-Column Edit Profile Drawer */}
            {edit && (
              <form
                className="panel profileEditForm"
                onSubmit={(e) => {
                  e.preventDefault();
                  const d = Object.fromEntries(new FormData(e.currentTarget));
                  const rawEmail = String(d.email || "").trim();
                  const currentEmail = String(me?.email || "").trim().toLowerCase();
                  if (rawEmail && rawEmail.toLowerCase() !== currentEmail) {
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
                <div className="row spread">
                  <h3>Edit profile details</h3>
                  <button
                    type="button"
                    className="plain"
                    onClick={() => editProfile(false)}
                  >
                    Cancel
                  </button>
                </div>
                <div className="avatarRow profileEditAvatarBox">
                  <span className="monogram">
                    <Avatar person={me} name={name} />
                  </span>
                  <div className="fields" style={{ flex: 1 }}>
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
                            playSuccess();
                            setClub(
                              await api("club", {
                                action: "read",
                                directory: root,
                                community: true,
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
                    <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                      <small>JPEG, PNG or WebP up to 400 KB.</small>
                      {me.has_avatar && (
                        <button
                          type="button"
                          className="plain danger"
                          disabled={busy}
                          onClick={async () => {
                            wait(true);
                            tell("");
                            try {
                              setClub(
                                await api("club", {
                                  action: "removeAvatar",
                                  directory: root,
                                  community: true,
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
                </div>
                <div className="profileEditGrid">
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
                    Gmail or .edu email
                    <input
                      type="email"
                      name="email"
                      defaultValue={me.email || ""}
                      placeholder="name@gmail.com or 2331430@iub.edu.bd"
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
                  <label className="profileEditFull">
                    About you
                    <textarea
                      maxLength={240}
                      rows={3}
                      defaultValue={me.bio}
                      name="bio"
                      placeholder="Share your debate experience, speaking roles, or favourite topics…"
                    />
                  </label>
                </div>
                <div className="row" style={{ justifyContent: "flex-end" }}>
                  <button className="primary" disabled={busy}>
                    Save profile
                  </button>
                </div>
              </form>
            )}

            {/* 3. Balanced 6-Tile KPI Metrics Strip */}
            <div className="profileKpiGrid">
              {[
                [
                  "Sessions joined",
                  club.myRecord?.sessionsJoined ?? 0,
                  "/history",
                ],
                ["Sessions judged", club.myRecord?.judged ?? 0, "/history"],
                ["Wins", club.myRecord?.wins ?? 0, "/history"],
                ["Losses", club.myRecord?.losses ?? 0, "/history"],
                ["Saved motions", saved, "/motions?saved=1"],
                [
                  "Tournaments",
                  club.entries.filter((e) => e.uid === me?.uid).length,
                  "/tournaments",
                ],
              ].map(([k, n, url]) => (
                <a href={String(url)} className="panel profileKpiCard" key={k}>
                  <strong>{n}</strong>
                  <small>{k}</small>
                </a>
              ))}
            </div>

            {/* 4. Structured 2-Column Main & Right Rail Grid (No More Stretching!) */}
            <div className="profileLayoutGrid">
              <div className="profileMainCol">
                {admin && (
                  <AnnouncementSection
                    me={me}
                    announcements={club.announcements || []}
                    onRefresh={() => send({ action: "read" })}
                    onDelete={(id) => send({ action: "deleteAnnouncement", id })}
                  />
                )}
                <MyRecordSection record={club.myRecord} />
              </div>
              <div className="profileSideCol">
                <AvailabilitySection
                  slots={me.availability || []}
                  followersCount={me.followers_count || 0}
                  busy={busy}
                  onSave={(availability) =>
                    send({ action: "availability", availability })
                  }
                />
                <section className="panel profileCommunityCard">
                  <div className="row spread">
                    <h3>
                      <Users size={18} /> Fellow Debaters
                    </h3>
                    <span className="roomBadge">
                      {(club.fellows || []).length} members
                    </span>
                  </div>
                  <p>
                    Follow fellow IUBDC debaters, inspect their stats and free
                    practice schedules, and receive instant availability alerts.
                  </p>
                  <div className="profileCommunityStats">
                    <span>
                      <strong>{me.following_count || 0}</strong> following
                    </span>
                    <span>
                      <strong>
                        {(club.fellows || []).filter((f) => f.online).length}
                      </strong>{" "}
                      online now
                    </span>
                  </div>
                  <Link className="greenBtn" href="/debaters">
                    Browse Fellow Debaters <ChevronRight size={16} />
                  </Link>
                  <a
                    className="profileActionLink"
                    href="/downloads/IUBDC.apk"
                    download="IUBDC.apk"
                    style={{ justifyContent: "center" }}
                  >
                    <Smartphone size={15} /> Download Android App (.apk)
                  </a>
                </section>
                <Credentials handle={me.handle} />
              </div>
            </div>

            {/* 5. Super Admin Directory (Full Width for Table Readability) */}
            {root && <Directory club={club} send={send} />}
          </div>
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
                    <option value="2">British Parliamentary</option>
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
  const isAdmin = ["admin", "super"].includes(club?.me?.role || "");
  const [field, fields] = useState({
    name: "",
    joinMode: "speaker" as "speaker" | "judge" | "observer",
    pickedSlots: [] as number[],
    side: 0,
    team: 0,
    f: 1,
    seconds: 120,
    prep: false,
    fixture: "",
  });
  const [activeRoom, setActiveRoom] = useState<{
    id: string;
    motion: string;
    canClose: boolean;
  } | null>(null);
  const [motion, select] = useState<Motion>();
  const [useVeto, setUseVeto] = useState(false);
  const [vetoList, setVetoList] = useState<string[]>([
    "This House would ban smartphones in schools.",
    "This House believes that the AI race does more harm than good.",
    "This House regrets the rise of short-form algorithmic video.",
  ]);
  const [randomizing, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [problem, tell] = useState("");
  const update = (v: Partial<typeof field>) => fields((x) => ({ ...x, ...v }));
  useEffect(() => {
    select(JSON.parse(sessionStorage.getItem("choice") || "null") || undefined);
    const fixture = JSON.parse(sessionStorage.getItem("fixture") || "null");
    const draft = JSON.parse(sessionStorage.getItem("draft") || "null");
    if (draft) {
      const df = [0, 1, 2].includes(Number(draft.f)) ? Number(draft.f) : 1;
      const dSide = draft.side === 1 ? 1 : 0;
      const dTeam =
        typeof draft.team === "number" &&
        draft.team >= 0 &&
        draft.team <= (df === 2 ? 3 : 1)
          ? draft.team
          : dSide;
      update({
        name: draft.name || "",
        joinMode: draft.joinMode || "speaker",
        pickedSlots: Array.isArray(draft.pickedSlots) ? draft.pickedSlots : [],
        side: dTeam % 2,
        team: dTeam,
        f: df,
        seconds: Number(draft.seconds || 120),
        prep: !!draft.prep,
      });
    }
    if (fixture) {
      update({
        joinMode: "speaker",
        pickedSlots: [],
        fixture: fixture.fixture,
        side: 0,
        team: 0,
        f: fixture.format,
      });
    }
  }, []);
  useEffect(() => {
    if (!club?.me) return;
    fields((x) => ({
      ...x,
      name: x.name || club.me.display,
      f:
        x.fixture || sessionStorage.getItem("draft")
          ? x.f
          : club.me.preferred,
    }));
    // Only regular debaters who already CREATED an open room must close it before creating another.
    // Admins and Super Admins can create multiple rooms freely without closing existing ones.
    if (isAdmin) {
      setActiveRoom(null);
      return;
    }
    request("archive&id=&q=&page=0")
      .then((res) => {
        const mine = (res.rooms || []).find((r: any) => r.is_mine);
        if (mine) {
          setActiveRoom({
            id: mine.id,
            motion: mine.motion,
            canClose: true,
          });
        } else {
          setActiveRoom(null);
        }
      })
      .catch(() => {});
  }, [club, isAdmin]);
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
  async function shuffleVeto() {
    setBusy(true);
    try {
      const rows = await loadLibrary();
      const picks: string[] = [];
      const used = new Set<number>();
      while (picks.length < 3 && used.size < rows.length) {
        const idx = Math.floor(Math.random() * rows.length);
        if (!used.has(idx) && rows[idx]?.title) {
          used.add(idx);
          picks.push(rows[idx].title);
        }
      }
      if (picks.length === 3) setVetoList(picks);
    } catch {
      tell("Could not reach the motion library.");
    } finally {
      setBusy(false);
    }
  }
  function browse() {
    sessionStorage.setItem("draft", JSON.stringify({ ...field, fixture: "" }));
    location.assign("/motions");
  }
  const activeTeam =
    field.f === 2
      ? field.team >= 0 && field.team <= 3
        ? field.team
        : field.side
      : field.side === 1
        ? 1
        : 0;
  const activeTeamInfo = teamInfoFor(field.f, activeTeam);
  const sideSlots = speakerSlots(field.f).filter(
    (sl) => sl.team === activeTeam,
  );
  const validSideIndices = new Set(sideSlots.map((sl) => sl.index));
  const selectedSlots = field.pickedSlots.filter((idx) =>
    validSideIndices.has(idx),
  );
  const effectiveSlots =
    selectedSlots.length > 0
      ? selectedSlots
      : sideSlots[0]
        ? [sideSlots[0].index]
        : [];

  function toggleSetupSlot(slotIndex: number) {
    const current = effectiveSlots;
    const exists = current.includes(slotIndex);
    const next = exists
      ? current.length > 1
        ? current.filter((x) => x !== slotIndex)
        : current
      : [...current, slotIndex];
    update({ pickedSlots: next });
  }

  async function createAndGo(destination: "room" | "sessions") {
    if (!field.name.trim()) {
      tell("Enter your display name.");
      return;
    }
    if (activeRoom) {
      tell(
        `You already have an active room (“${activeRoom.motion}”). Close it before creating another.`,
      );
      return;
    }
    setCreating(true);
    tell("");
    try {
      const effectiveMode =
        destination === "sessions" && isAdmin ? "observer" : field.joinMode;
      const motionTitle =
        motion?.title ||
        "This House believes that the AI race does more harm than good.";
      const vetoPayload =
        field.f === 1 && useVeto && vetoList.every((v) => v.trim().length > 4)
          ? vetoList.map((title) => ({ title: title.trim() }))
          : undefined;
      const res = await api("roomCreate", {
        motion: vetoPayload ? vetoPayload[0].title : motionTitle,
        format: field.f,
        seconds: field.seconds,
        prep: field.prep,
        selected: vetoPayload ? undefined : motion,
        vetoMotions: vetoPayload,
        fixture: field.fixture || undefined,
        joinMode: effectiveMode,
        side: activeTeam % 2,
        team: activeTeam,
        slots: effectiveMode === "speaker" ? effectiveSlots : undefined,
        displayName: field.name.trim(),
      });
      if (field.fixture && res.id) {
        await api("club", {
          action: "link",
          fixture: field.fixture,
          link: "?room=" + res.id,
        }).catch(() => {});
      }
      sessionStorage.removeItem("fixture");
      sessionStorage.removeItem("draft");
      if (destination === "sessions") {
        sessionStorage.removeItem("roomId");
        location.assign("/sessions");
      } else {
        sessionStorage.setItem("roomId", res.id);
        location.assign(res.roomUrl);
      }
    } catch (e) {
      tell(e instanceof Error ? e.message : "Could not create debate room.");
    } finally {
      setCreating(false);
    }
  }
  const fixture = !!field.fixture;
  return (
    <>
      <Intro title="Set up a live debate room">
        <p>
          Human vs Human chamber with a live Human Judge. Your room publishes
          immediately to Debate Sessions so others can pick open seats.
        </p>
      </Intro>
      <main className="wrap prepGrid">
        {!isAdmin && activeRoom && (
          <section className="panel activeSessionBanner row spread" style={{ gridColumn: "1 / -1" }}>
            <div>
              <strong>You already created an active debate room</strong>
              <p>
                “{activeRoom.motion}” is still open. Close your room before
                creating a new one or joining another session.
              </p>
            </div>
            <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
              <a className="greenBtn" href={"/room?room=" + activeRoom.id}>
                Open active room
              </a>
              {activeRoom.canClose && (
                <button
                  type="button"
                  className="danger"
                  onClick={async () => {
                    if (!confirm("Close your current debate room?")) return;
                    await api("roomClose", { id: activeRoom.id }).catch(() => {});
                    setActiveRoom(null);
                  }}
                >
                  Close current room
                </button>
              )}
            </div>
          </section>
        )}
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
            How are you joining?
            <div className="toggle">
              <button
                type="button"
                className={field.joinMode === "speaker" ? "on" : ""}
                onClick={() => update({ joinMode: "speaker" })}
              >
                <Users />
                Debater
              </button>
              <button
                type="button"
                disabled={fixture}
                className={field.joinMode === "judge" ? "on" : ""}
                onClick={() => update({ joinMode: "judge" })}
              >
                <Gavel />
                Judge
              </button>
              {isAdmin && (
                <button
                  type="button"
                  disabled={fixture}
                  className={field.joinMode === "observer" ? "on" : ""}
                  onClick={() => update({ joinMode: "observer" })}
                >
                  <ShieldCheck />
                  Moderator only
                </button>
              )}
            </div>
            <small>
              {field.joinMode === "observer"
                ? "Opens the room on Sessions without taking a speaker or judge seat. You retain full room controls alongside the Judge."
                : field.joinMode === "judge"
                  ? "You will sit as the Human Judge with full room & moderator controls (clock, mute all, swap benches, spectate, kick, close)."
                  : "Pick Government or Opposition and your speaker position(s). You can swap roles inside your team in the lobby; a Judge or Admin Moderator controls the debate clock."}
            </small>
          </div>
          {field.joinMode === "speaker" && (
            <>
              {field.f === 2 ? (
                <div className="field">
                  Choose your BP competing team (4 teams · 2 speakers each)
                  <div className="bpBenchStack">
                    <div className="bpBenchBox gov">
                      <span className="bpBenchTitle">
                        <Landmark size={14} /> Government Bench
                      </span>
                      <div className="bpBenchPair">
                        {teamList(2)
                          .filter((ti) => ti.bench === 0)
                          .map((ti) => (
                            <button
                              key={ti.key}
                              type="button"
                              disabled={fixture}
                              className={
                                "bpTeamBtn" +
                                (activeTeam === ti.id ? " on" : "")
                              }
                              onClick={() =>
                                update({
                                  team: ti.id,
                                  side: ti.bench,
                                  pickedSlots: [],
                                })
                              }
                            >
                              <strong>{ti.name}</strong>
                              <small>{ti.code} · 2 speakers</small>
                            </button>
                          ))}
                      </div>
                      <small className="bpBenchNote">
                        Both teams support the motion, but they compete
                        separately.
                      </small>
                    </div>
                    <div className="bpBenchBox opp">
                      <span className="bpBenchTitle">
                        <Scale size={14} /> Opposition Bench
                      </span>
                      <div className="bpBenchPair">
                        {teamList(2)
                          .filter((ti) => ti.bench === 1)
                          .map((ti) => (
                            <button
                              key={ti.key}
                              type="button"
                              disabled={fixture}
                              className={
                                "bpTeamBtn" +
                                (activeTeam === ti.id ? " on" : "")
                              }
                              onClick={() =>
                                update({
                                  team: ti.id,
                                  side: ti.bench,
                                  pickedSlots: [],
                                })
                              }
                            >
                              <strong>{ti.name}</strong>
                              <small>{ti.code} · 2 speakers</small>
                            </button>
                          ))}
                      </div>
                      <small className="bpBenchNote">
                        Both teams oppose the motion, but they compete
                        separately.
                      </small>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="field">
                  Your side
                  <div className="toggle">
                    {sides.map((v, i) => (
                      <button
                        type="button"
                        disabled={fixture}
                        key={v}
                        className={activeTeam === i ? "on" : ""}
                        onClick={() =>
                          update({ side: i, team: i, pickedSlots: [] })
                        }
                      >
                        {i ? <Scale /> : <Landmark />}
                        {v}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="field">
                Choose your speaking seat(s) in{" "}
                <strong>{activeTeamInfo?.name || sides[field.side]}</strong>
                <div className="checklistGrid" style={{ marginTop: 6 }}>
                  {sideSlots.map((sl) => (
                    <label key={sl.index} className="checkItem">
                      <input
                        type="checkbox"
                        checked={effectiveSlots.includes(sl.index)}
                        onChange={() => toggleSetupSlot(sl.index)}
                      />
                      <span>{sl.role}</span>
                    </label>
                  ))}
                </div>
                <small>
                  You can release any seat or swap roles within{" "}
                  {activeTeamInfo?.name || "your team"} inside the lobby.
                </small>
              </div>
            </>
          )}
          <div className="row spread">
            <h3>
              <BookOpen />
              Format
            </h3>
            <button
              type="button"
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
              const nextF = +e.target.value;
              update({
                f: nextF,
                prep: false,
                team: nextF === 2 ? field.team : field.side,
                pickedSlots: [],
              });
            }}
          >
            {formats.map((f, i) => (
              <option key={f} value={i}>
                {f}
              </option>
            ))}
          </select>
          {field.f ? (
            <>
              <label className="check">
                <input
                  type="checkbox"
                  checked={field.prep}
                  onChange={(e) => update({ prep: e.target.checked })}
                />
                {field.f === 2
                  ? "Include 15 min private prep (4 isolated rooms: OG, OO, CG, CO)"
                  : "Include 30 min private prep (2 isolated lobbies: Gov & Opp)"}
              </label>
              {field.f === 1 && !fixture && (
                <>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={useVeto}
                      onChange={(e) => setUseVeto(e.target.checked)}
                    />
                    Optional: Use AP 3-motion veto draw (Gov &amp; Opp each veto
                    1)
                  </label>
                  {useVeto && (
                    <div className="vetoSetupBox">
                      <div className="row spread">
                        <small>
                          <strong>3 Candidate Motions</strong>
                        </small>
                        <button
                          type="button"
                          className="plain"
                          disabled={randomizing}
                          onClick={shuffleVeto}
                        >
                          <Shuffle size={13} />
                          Load 3 random
                        </button>
                      </div>
                      {vetoList.map((txt, idx) => (
                        <input
                          key={idx}
                          type="text"
                          maxLength={240}
                          placeholder={`Motion ${idx + 1}…`}
                          value={txt}
                          onChange={(e) =>
                            setVetoList((prev) =>
                              prev.map((v, k) => (k === idx ? e.target.value : v)),
                            )
                          }
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </>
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
              {(() => {
                const mf = classifyMotion(
                  motion?.title ||
                    "This House believes that the AI race does more harm than good.",
                );
                return mf ? (
                  <span className="motionTypePill" title={mf.burden}>
                    {mf.code} · {mf.label}
                  </span>
                ) : null;
              })()}
            </div>
            <h2>
              {motion?.title ||
                "This House believes that the AI race does more harm than good."}
            </h2>
            <p>
              {motion
                ? [motion.event, motion.year, motion.style]
                    .filter(Boolean)
                    .join(" · ")
                : "DLSU Pre-UADC 2024 · Round 2"}
            </p>
            {!fixture && (
              <div className="row">
                <button className="gold" onClick={browse}>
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
                <a
                  className="glass"
                  href={(() => {
                    const p = new URLSearchParams({
                      tab: "prep",
                      motion:
                        motion?.title ||
                        "This House believes that the AI race does more harm than good.",
                      format: String(field.f),
                    });
                    if (motion?.info) p.set("info", motion.info);
                    return "/motions?" + p.toString();
                  })()}
                >
                  <Sparkles size={16} />
                  Research brief
                </a>
              </div>
            )}
          </section>
          {motion?.info && (
            <details className="panel">
              <summary>Info slide</summary>
              <p>{motion.info}</p>
            </details>
          )}
          <section className="panel setupSummary">
            <h3>
              <Clock3 />
              Live room overview
            </h3>
            <p>
              {field.f === 2
                ? "4 competing teams (OG · OO · CG · CO) · 8 speakers · 7 min/speech · Human Judge"
                : `${order(field.f, field.seconds).length} speeches · ${
                    order(field.f, field.seconds).reduce(
                      (n, x) => n + x.duration,
                      0,
                    ) / 60
                  } min speaking time · Human vs Human · Human Judge`}
            </p>
            <small>
              No invite link required — debaters and a Human Judge can join
              directly from Debate Sessions and turn on their camera and mic.
            </small>
            {problem && (
              <div role="alert" className="fields">
                <p>{problem}</p>
                {problem.includes("Debate Sessions") ||
                problem.includes("active debate session") ? (
                  <a className="gold" href="/sessions">
                    Go to Debate Sessions
                  </a>
                ) : null}
              </div>
            )}
            {!club?.me ? (
              <a
                className="greenBtn"
                href="/profile?next=setup"
                onClick={() =>
                  sessionStorage.setItem("draft", JSON.stringify(field))
                }
              >
                Sign in to create a room
              </a>
            ) : (
              <div className="row">
                <button
                  className="primary"
                  disabled={creating || !!activeRoom}
                  onClick={() => void createAndGo("room")}
                >
                  <Mic />
                  {creating ? "Opening room…" : "Create & enter room"}
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    className="greenBtn"
                    disabled={creating || !!activeRoom}
                    onClick={() => void createAndGo("sessions")}
                  >
                    <Plus />
                    Pre-create on Sessions
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      </main>
    </>
  );
}

export function Chamber({
  s,
  card,
  judge,
}: {
  s: Studio;
  card: (n: number) => ReactNode;
  judge?: ReactNode;
}) {
  const [slot, setSlot] = useState(-1);
  const [swapTarget, setSwapTarget] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const scheduled = s.rounds,
    role = s.current;
  const active = s.active || s.phase === "Ready";
  const occ = slot >= 0 ? s.slotOwner(slot) : undefined;
  const isMine = !!(occ && s.myUid && occ.uid === s.myUid);
  const allSlots = s.allSlots;

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setErr("");
    try {
      await fn();
      setSlot(-1);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not update seat.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={"hall " + (s.active ? "inSession" : "")}>
      {slot >= 0 && ["Lobby", "Prep", "Ready"].includes(s.phase) && (
        <dialog
          className="seatDialog"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => setSlot(-1)}
        >
          <div className="inner fields">
            <div className="row spread">
              <h2>
                {scheduled[slot]?.role}
                {s.c.f === 2 && (
                  <small style={{ display: "block", fontSize: 13, fontWeight: 500, opacity: 0.78 }}>
                    {scheduled[slot]?.team}
                  </small>
                )}
              </h2>
              <button
                type="button"
                aria-label="Close"
                className="icon"
                onClick={() => setSlot(-1)}
              >
                <X />
              </button>
            </div>
            <p>
              {occ
                ? isMine
                  ? `You hold this seat (${occ.name}).`
                  : `Occupied by ${occ.name}.`
                : "This speaker seat is open."}
            </p>
            {err && (
              <p role="alert" className="feedback">
                {err}
              </p>
            )}
            <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
              {!occ &&
                !s.isJudge &&
                !s.isAudience &&
                (s.myTeam === -1 ||
                  s.myTeam === slotTeamIndex(s.c.f, slot)) &&
                (s.mySlots.length > 0 ? (
                  <>
                    <button
                      type="button"
                      className="greenBtn"
                      disabled={busy}
                      onClick={() => {
                        playSuccess();
                        void act(() => s.moveSeat(slot, s.name));
                      }}
                    >
                      Switch to this role
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        playSuccess();
                        void act(() => s.claimSeat(slot, s.name));
                      }}
                    >
                      Also hold this seat
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="greenBtn"
                    disabled={busy}
                    onClick={() => {
                      playSuccess();
                      void act(() => s.claimSeat(slot, s.name));
                    }}
                  >
                    Take this seat
                  </button>
                ))}
              {isMine && (
                <button
                  type="button"
                  className="danger"
                  disabled={busy}
                  onClick={() => {
                    playUnfollow();
                    void act(() => s.leaveSeat(slot));
                  }}
                >
                  Release speaker seat
                </button>
              )}
              {s.canControl && occ && !isMine && (
                <button
                  type="button"
                  className="danger"
                  disabled={busy}
                  onClick={() => void act(() => s.leaveSeat(slot))}
                >
                  Clear seat
                </button>
              )}
            </div>
            {s.canControl && (
              <div className="fields" style={{ marginTop: 8 }}>
                <label>
                  Swap with another speaker position (Gov or Opp)
                  <select
                    value={swapTarget}
                    onChange={(e) => setSwapTarget(Number(e.target.value))}
                  >
                    <option value={-1}>Choose position to swap with…</option>
                    {allSlots
                      .filter((x) => x.index !== slot)
                      .map((x) => {
                        const targetOcc = s.slotOwner(x.index);
                        return (
                          <option key={x.index} value={x.index}>
                            {x.role} ({targetOcc ? targetOcc.name : "Open"})
                          </option>
                        );
                      })}
                  </select>
                </label>
                <button
                  type="button"
                  className="primary"
                  disabled={busy || swapTarget < 0}
                  onClick={() => void act(() => s.swapSlots(slot, swapTarget))}
                >
                  Swap positions
                </button>
              </div>
            )}
          </div>
        </dialog>
      )}
      {judge ?? (
        <div className="judgeSeat">
          <Gavel />
          {s.judgeUid ? `Judge · ${s.judgeName}` : "Judge seat open"}
        </div>
      )}
      {[1, 0].map((side) => {
        const renderSeatBtn = (turn: (typeof scheduled)[number], i: number) => (
          <button
            key={i}
            disabled={!s.canClaimSlot(i)}
            title={
              s.slotOwner(i) &&
              (!s.myUid || s.slotOwner(i)!.uid !== s.myUid)
                ? s.canControl
                  ? "Manage or swap " + s.slotOwner(i)!.name
                  : "Taken by " + s.slotOwner(i)!.name
                : s.slotOwner(i)?.uid === s.myUid
                  ? "Click to leave seat"
                  : s.canClaimSlot(i)
                    ? s.mySlots.length > 0
                      ? "Switch to or hold " + turn.role
                      : "Claim " + turn.role
                    : s.myTeam !== -1 &&
                        slotTeamIndex(s.c.f, i) !== s.myTeam
                      ? `Locked to ${s.myTeamInfo?.name || sides[s.mySide]} — only the Judge can swap teams`
                      : ""
            }
            onClick={() => {
              setErr("");
              setSwapTarget(-1);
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
            <b>{s.ownerOf(i) || (s.canClaimSlot(i) ? "+" : "Open")}</b>
          </button>
        );
        return (
          <div key={side} className={"bench seat" + side}>
            {card(side)}
            {s.c.f === 2 ? (
              <div className="bpChamberBench">
                {teamList(2)
                  .filter((ti) => ti.bench === side)
                  .map((ti) => (
                    <div key={ti.key} className="bpChamberTeamGroup">
                      <div className="bpChamberTeamHead">
                        <strong>{ti.name}</strong>
                        <span>{ti.code} · 2 speakers</span>
                      </div>
                      <div className="benchRoles">
                        {scheduled.map(
                          (turn, i) =>
                            slotTeamIndex(2, i) === ti.id &&
                            renderSeatBtn(turn, i),
                        )}
                      </div>
                    </div>
                  ))}
                <small className="bpChamberNote">
                  {side === 0
                    ? "Both teams support the motion, but they compete separately."
                    : "Both teams oppose the motion, but they compete separately."}
                </small>
              </div>
            ) : (
              <div className="benchRoles">
                {scheduled.map(
                  (turn, i) =>
                    turn.side === side &&
                    !turn.role.includes("reply") &&
                    renderSeatBtn(turn, i),
                )}
              </div>
            )}
          </div>
        );
      })}
      <div className={"floorClock" + (s.overtime > 0 ? " overtime" : "")}>
        <small>
          {s.phase === "Prep"
            ? s.prepPaused
              ? "Prep paused"
              : "Team preparation"
            : s.phase === "Complete"
              ? "Round complete"
              : s.phase === "Lobby"
                ? "First speaker"
                : s.overtime > 0
                  ? "Overtime · Judge grace"
                  : "Speech " + (s.i + 1) + " of " + scheduled.length}
        </small>
        <strong>
          {s.phase === "Complete"
            ? "✓"
            : s.overtime > 0
              ? "+" + clock(s.overtime)
              : clock(
                  s.active || s.phase === "Prep" ? s.remaining : role.duration,
                )}
        </strong>
        <span>
          {s.phase === "Complete"
            ? "Review available"
            : s.phase === "Prep"
              ? s.c.f === 2
                ? "4 private prep rooms (OG · OO · CG · CO)"
                : "2 private prep lobbies (Gov & Opp)"
              : role.role}
        </span>
      </div>
    </div>
  );
}
