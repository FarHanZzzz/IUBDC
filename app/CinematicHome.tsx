"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  ArrowDown,
  ArrowRight,
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Crown,
  Gavel,
  Globe,
  LibraryBig,
  LogIn,
  Medal,
  Mic,
  Timer,
  Trophy,
  Users,
  X,
} from "lucide-react";
import stats from "./stats.json";
import { count, themes } from "./library";
import { CountUp, SpotlightCard, SpotlightLink } from "./ReactBits";
import {
  AdaptiveCursor,
  EASE_EDITORIAL,
  EASE_SMOOTH,
  FeatureCardReveal,
  MagneticWrap,
  ParallaxFrame,
  ScrollProgressLine,
  ScrollTextReveal,
  WordsPullUp,
  WordsPullUpMultiStyle,
} from "./MotionPrimitives";

type GalleryCategory = "All" | "Debate Events" | "Women's Day" | "Iftaar";

interface GalleryPhoto {
  id: string;
  src: string;
  title: string;
  category: Exclude<GalleryCategory, "All">;
  caption: string;
  span: "wide" | "tall" | "standard";
  objectPosition: string;
  parallaxOffset: number;
}

const CURATED_PHOTOS: GalleryPhoto[] = [
  {
    id: "debate-floor",
    src: "/events/debate-floor.webp",
    title: "DeBattle ’26 — Parliamentary Floor",
    category: "Debate Events",
    caption:
      "A speaker takes the floor mid-round as the Opposition bench listens and the Adjudicator tracks clash and structure.",
    span: "tall",
    objectPosition: "50% 22%",
    parallaxOffset: 22,
  },
  {
    id: "debate-chamber",
    src: "/events/debate-chamber.webp",
    title: "Clash of Departments — Live Chamber",
    category: "Debate Events",
    caption:
      "Government and Opposition benches seated opposite the Adjudicator during inter-departmental parliamentary rounds at IUB.",
    span: "wide",
    objectPosition: "50% 35%",
    parallaxOffset: -16,
  },
  {
    id: "womens-day-podium",
    src: "/events/womens-day-podium.webp",
    title: "International Women’s Day — Podium Address",
    category: "Women's Day",
    caption:
      "Addressing the IUB Multipurpose Hall from the IUBDC lectern during the club’s International Women’s Day dialogue.",
    span: "standard",
    objectPosition: "50% 20%",
    parallaxOffset: 16,
  },
  {
    id: "debate-auditorium",
    src: "/events/debate-auditorium.webp",
    title: "Opening Assembly — IUB Auditorium",
    category: "Debate Events",
    caption:
      "Debaters and adjudicators gathered in the main auditorium preparing for the opening motion release.",
    span: "tall",
    objectPosition: "50% 25%",
    parallaxOffset: 24,
  },
  {
    id: "womens-day-dialogue",
    src: "/events/womens-day-dialogue.webp",
    title: "Open Floor Dialogue & Perspectives",
    category: "Women's Day",
    caption:
      "Hands raised across the room during open floor engagement—inclusive, candid discourse beyond the formal round.",
    span: "standard",
    objectPosition: "50% 30%",
    parallaxOffset: -18,
  },
  {
    id: "iftaar-community",
    src: "/events/iftaar-community.webp",
    title: "Annual IUBDC Iftar Celebration",
    category: "Iftaar",
    caption:
      "Current debaters, novices, and alumni coming together at Independent University, Bangladesh for the annual club Iftar.",
    span: "wide",
    objectPosition: "50% 42%",
    parallaxOffset: 14,
  },
  {
    id: "debate-briefing",
    src: "/events/debate-briefing.webp",
    title: "Adjudication & Conduct Briefing",
    category: "Debate Events",
    caption:
      "Setting expectations for respectful parliamentary conduct and constructive adjudication before round one.",
    span: "standard",
    objectPosition: "50% 24%",
    parallaxOffset: -14,
  },
  {
    id: "womens-day-group",
    src: "/events/womens-day-group.webp",
    title: "Voices of IUBDC",
    category: "Women's Day",
    caption:
      "Members, speakers, and guests celebrating women’s leadership and solidarity in Bangladeshi university debating.",
    span: "wide",
    objectPosition: "50% 25%",
    parallaxOffset: 18,
  },
];

const CATEGORIES: GalleryCategory[] = [
  "All",
  "Debate Events",
  "Women's Day",
  "Iftaar",
];

export default function CinematicHome({
  me,
}: {
  me?: { handle?: string; name?: string; role?: string } | null;
}) {
  const heroRef = useRef<HTMLElement | null>(null);
  const manifestoRef = useRef<HTMLElement | null>(null);
  const reduce = useReducedMotion();

  // Scroll-driven multi-plane 3D parallax for Hero
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const bgScrollY = useTransform(heroScroll, [0, 1], [0, 90]);
  const bgScale = useTransform(heroScroll, [0, 1], [1.06, 1.16]);
  const backWordY = useTransform(heroScroll, [0, 1], [0, 56]);
  const bustScrollY = useTransform(heroScroll, [0, 1], [0, 26]);
  const bustScale = useTransform(heroScroll, [0, 1], [1, 1.06]);
  const frontWordY = useTransform(heroScroll, [0, 1], [0, -34]);
  const ghostY = useTransform(heroScroll, [0, 1], [0, -40]);
  const hudOpacity = useTransform(heroScroll, [0, 0.78], [1, 0.15]);

  // True 3D desktop mouse tilt & multi-plane depth separation
  const rawMouseX = useMotionValue(0);
  const rawMouseY = useMotionValue(0);
  const smoothX = useSpring(rawMouseX, { stiffness: 110, damping: 22 });
  const smoothY = useSpring(rawMouseY, { stiffness: 110, damping: 22 });

  const stageRotateY = useTransform(smoothX, [-0.5, 0.5], [-6.5, 6.5]);
  const stageRotateX = useTransform(smoothY, [-0.5, 0.5], [4.5, -4.5]);
  const backWordX = useTransform(smoothX, [-0.5, 0.5], [14, -14]);
  const bustMouseX = useTransform(smoothX, [-0.5, 0.5], [-10, 10]);
  const bustMouseY = useTransform(smoothY, [-0.5, 0.5], [-7, 7]);
  const frontWordX = useTransform(smoothX, [-0.5, 0.5], [-24, 24]);

  // Scroll-driven 3D perspective emergence for Section 2 (Manifesto + subtle club photo)
  const { scrollYProgress: manifestoScroll } = useScroll({
    target: manifestoRef,
    offset: ["start end", "end start"],
  });
  const clubBgY = useTransform(manifestoScroll, [0, 1], [-46, 46]);
  const clubBgScale = useTransform(manifestoScroll, [0, 1], [1.08, 1.0]);
  const manifestoRotateX = useTransform(
    manifestoScroll,
    [0, 0.36, 0.72, 1],
    [12, 0, 0, -5],
  );
  const manifestoScale = useTransform(
    manifestoScroll,
    [0, 0.36, 1],
    [0.95, 1, 0.99],
  );
  const manifestoY = useTransform(manifestoScroll, [0, 0.36], [42, 0]);

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (reduce || !heroRef.current) return;
    const rect = heroRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    rawMouseX.set(nx);
    rawMouseY.set(ny);
  };

  const handleHeroMouseLeave = () => {
    rawMouseX.set(0);
    rawMouseY.set(0);
  };

  // Interactive Photo Showcase state
  const [activeCategory, setActiveCategory] = useState<GalleryCategory>("All");
  const [lightboxId, setLightboxId] = useState<string | null>(null);

  const visiblePhotos =
    activeCategory === "All"
      ? CURATED_PHOTOS
      : CURATED_PHOTOS.filter((p) => p.category === activeCategory);

  const activePhotoIndex = lightboxId
    ? visiblePhotos.findIndex((p) => p.id === lightboxId)
    : -1;
  const activePhoto =
    activePhotoIndex >= 0 ? visiblePhotos[activePhotoIndex] : null;

  useEffect(() => {
    if (!activePhoto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxId(null);
      if (e.key === "ArrowRight") {
        const next = (activePhotoIndex + 1) % visiblePhotos.length;
        setLightboxId(visiblePhotos[next].id);
      }
      if (e.key === "ArrowLeft") {
        const prev =
          (activePhotoIndex - 1 + visiblePhotos.length) % visiblePhotos.length;
        setLightboxId(visiblePhotos[prev].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activePhoto, activePhotoIndex, visiblePhotos]);

  return (
    <>
      <ScrollProgressLine />
      <AdaptiveCursor />

      {/* CONTINUOUS DARK PLUM 3D OPENING UNIVERSE (ACT 1 + ACT 2 BLENDED SEAMLESSLY) */}
      <div className="cinemaDarkStage">
        {/* ACT 1 — TRUE 3D LAYERED SOCRATES HERO */}
        <section
          ref={heroRef}
          className="cinemaHero3D"
          onMouseMove={handleHeroMouseMove}
          onMouseLeave={handleHeroMouseLeave}
          aria-label="IUB Debate Club hero"
        >
          {/* Plane 0: Sunlit Classical Arch Backdrop */}
          <motion.div
            className="hero3dBackdrop"
            style={reduce ? undefined : { y: bgScrollY, scale: bgScale }}
            aria-hidden="true"
          >
            <img
              src="/socrates-backdrop.webp"
              alt=""
              loading="eager"
              fetchPriority="high"
            />
          </motion.div>

          {/* Film grain & seamless bottom blend into Section 2 */}
          <div className="cinemaNoise" aria-hidden="true" />
          <div className="hero3dAtmosphere" aria-hidden="true" />

          {/* Ghost Watermark Across Upper Arch */}
          <motion.div
            className="hero3dGhost"
            style={reduce ? undefined : { y: ghostY }}
            aria-hidden="true"
          >
            <span>ELENCHUS</span>
          </motion.div>

          {/* Top Eyebrow */}
          <div className="wrap hero3dTopBar">
            <div className="homeEyebrow">
              <span className="homeRule" aria-hidden="true" />
              IUBDC · Independent University, Bangladesh
            </div>
          </div>

          {/* 3D Perspective Sandwich: "Take" (Behind) -> Socrates Bust (Middle) -> "the floor" (Front) */}
          <div className="hero3dStagePerspective">
            <motion.div
              className="hero3dStage"
              style={
                reduce
                  ? undefined
                  : { rotateX: stageRotateX, rotateY: stageRotateY }
              }
            >
              {/* Plane 1: Giant "Take" tucked behind Socrates' head */}
              <motion.div
                className="hero3dWordBack"
                style={reduce ? undefined : { x: backWordX, y: backWordY }}
                aria-hidden="true"
              >
                <WordsPullUp text="Take" immediate />
              </motion.div>

              {/* Plane 2: Monumental Transparent Socrates Bust Cutout */}
              <motion.div
                className="hero3dBustWrap"
                style={
                  reduce
                    ? undefined
                    : {
                        x: bustMouseX,
                        y: bustScrollY,
                        scale: bustScale,
                      }
                }
              >
                <motion.img
                  src="/socrates-bust.webp"
                  alt="Classical marble sculpture of Socrates"
                  className="hero3dBustImg"
                  style={reduce ? undefined : { y: bustMouseY }}
                  initial={reduce ? false : { opacity: 0, scale: 0.94, y: 24 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: 0.95, ease: EASE_EDITORIAL }}
                  loading="eager"
                  fetchPriority="high"
                />
              </motion.div>

              {/* Plane 3: Giant Sweeping Italic "the floor" IN FRONT OF Socrates */}
              <motion.div
                className="hero3dWordFront"
                style={reduce ? undefined : { x: frontWordX, y: frontWordY }}
                aria-hidden="true"
              >
                <WordsPullUp text="the floor" delayOffset={0.18} immediate />
              </motion.div>

              {/* Accessible H1 for screen readers & SEO */}
              <h1 className="srOnlyHeading">
                Take the floor — IUB Debate Club
              </h1>
            </motion.div>
          </div>

          {/* Bottom Editorial HUD: Manifesto + Magnetic Pill CTAs (Left) & Glass Metrics Box (Right) */}
          <motion.div
            className="wrap hero3dBottomBar"
            style={reduce ? undefined : { opacity: hudOpacity }}
          >
            <motion.div
              className="hero3dBottomLeft"
              initial={reduce ? false : { y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.42, duration: 0.8, ease: EASE_EDITORIAL }}
            >
              <p className="hero3dStatement">
                WE BELIEVE DEBATE IS NOT JUST SPEECH; IT’S A DISCIPLINE OF
                REASON, EVIDENCE, AND COURAGEOUS INQUIRY.
              </p>

              {me ? (
                <div className="cinemaHeroCtaStack">
                  <MagneticWrap>
                    <Link
                      className="cinemaPillCta isGold"
                      href="/setup"
                      data-cursor="Debate"
                    >
                      <Mic size={16} />
                      <span>Enter live chamber</span>
                      <span className="cinemaPillArrow" aria-hidden="true">
                        <ArrowRight size={15} />
                      </span>
                    </Link>
                  </MagneticWrap>
                  <MagneticWrap>
                    <Link
                      className="cinemaPillCta isGlass"
                      href="/motions"
                      data-cursor="Explore"
                    >
                      <LibraryBig size={16} />
                      <span>Motion library &amp; prep</span>
                      <span className="cinemaPillArrow" aria-hidden="true">
                        <ArrowRight size={15} />
                      </span>
                    </Link>
                  </MagneticWrap>
                </div>
              ) : (
                <div className="cinemaHeroCtaStack">
                  <MagneticWrap>
                    <Link
                      className="cinemaPillCta isGold"
                      href="/profile"
                      data-cursor="Join"
                    >
                      <LogIn size={16} />
                      <span>Sign in to join IUBDC</span>
                      <span className="cinemaPillArrow" aria-hidden="true">
                        <ArrowRight size={15} />
                      </span>
                    </Link>
                  </MagneticWrap>
                  <MagneticWrap>
                    <Link
                      className="cinemaPillCta isGlass"
                      href="/motions"
                      data-cursor="Explore"
                    >
                      <LibraryBig size={16} />
                      <span>Motion library &amp; prep</span>
                      <span className="cinemaPillArrow" aria-hidden="true">
                        <ArrowRight size={15} />
                      </span>
                    </Link>
                  </MagneticWrap>
                </div>
              )}
            </motion.div>

            <motion.dl
              className="hero3dMetricsCard"
              aria-label="Club overview"
              initial={reduce ? false : { y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.54, duration: 0.8, ease: EASE_SMOOTH }}
            >
              <div className="hero3dMetricPrimary">
                <dd>
                  <CountUp to={stats.size} separator="," duration={1.15} />
                </dd>
                <dt>Archive motions</dt>
              </div>
              <div className="hero3dMetricDivider" aria-hidden="true" />
              <div className="hero3dMetricStack">
                <div>
                  <dd>UADC Asian Open Champions</dd>
                  <dt>International milestone</dt>
                </div>
                <div>
                  <dd>Quick Duel · AP · BP</dd>
                  <dt>Debate formats</dt>
                </div>
              </div>
            </motion.dl>
          </motion.div>
        </section>

        {/* ACT 2 — SEAMLESSLY BLENDED 3D CLUB MANIFESTO (Subtle Authentic Club Photo Backdrop, No Socratic Tradition Pill) */}
        <section
          ref={manifestoRef}
          className="blendedManifestoSection"
          aria-label="Philosophy of IUB Debate Club"
        >
          {/* Subtle Authentic Club Photograph from Google Drive Blending Into Deep Plum */}
          <motion.div
            className="blendedClubBgWrap"
            style={reduce ? undefined : { y: clubBgY, scale: clubBgScale }}
            aria-hidden="true"
          >
            <img
              src="/events/iftaar-community.webp"
              alt=""
              className="blendedClubBgImg"
              loading="eager"
              decoding="async"
            />
          </motion.div>
          <div className="blendedManifestoGlow" aria-hidden="true" />
          <div className="cinemaNoise" aria-hidden="true" />

          <div className="wrap blendedManifestoPerspective">
            <motion.div
              className="blendedManifestoInner"
              style={
                reduce
                  ? undefined
                  : {
                      rotateX: manifestoRotateX,
                      scale: manifestoScale,
                      y: manifestoY,
                    }
              }
            >
              <div className="blendedManifestoHeadline">
                <WordsPullUpMultiStyle
                  segments={[
                    { text: "Where rigorous inquiry meets" },
                    {
                      text: "the parliamentary floor.",
                      className: "socraticItalic",
                    },
                    {
                      text: "From questioning assumptions to Bangladesh’s first Asian Open title.",
                    },
                  ]}
                />
              </div>

              <ScrollTextReveal
                className="blendedManifestoLead"
                text="Founded at Independent University, Bangladesh, IUBDC trains speakers who examine every claim under pressure, test opposing worldviews with intellectual honesty, and persuade through disciplined logic. Across 46,573 tournament motions, live Judge-led chambers, and open campus dialogue, every speech sharpens how we think."
              />

              <div
                className="blendedMilestonePill"
                aria-label="Club highlights"
              >
                <span>1st Asian Open Title</span>
                <i aria-hidden="true" />
                <span>{count(stats.size)} Motions</span>
                <i aria-hidden="true" />
                <span>Live Judge-Led Chambers</span>
              </div>

              <a
                href="#platform"
                className="blendedScrollCue"
                data-cursor="Explore"
              >
                <span>Scroll to explore</span>
                <ArrowDown size={15} />
              </a>
            </motion.div>
          </div>
        </section>
      </div>

      <div className="homeCanvas cinemaCanvas" id="platform">
        <main className="wrap homeMain cinemaMain">
          {/* ACT 3 — THE CLUB PLATFORM (Live Chamber + Numbered 01 / 02 / 03 Pillars) */}
          <section
            className="editorialSection"
            aria-label="How IUBDC debates"
          >
            <div className="sectionHead homeSecHead cinemaSecHead">
              <div>
                <span className="homeSecKicker">The Club Platform</span>
                <WordsPullUpMultiStyle
                  className="cinemaSecHeadline"
                  segments={[
                    { text: "Built for the" },
                    { text: "parliamentary floor.", className: "secItalic" },
                  ]}
                />
              </div>
              <p className="cinemaSecLead">
                Live Asian &amp; British Parliamentary chambers paired with a
                46,000+ motion research archive and structured adjudication.
              </p>
            </div>

            <FeatureCardReveal index={0}>
              <SpotlightCard
                as="div"
                theme="dark"
                className="chamberShowcase cinemaChamberShowcase"
              >
                <img
                  src="/events/debate-chamber.webp"
                  alt=""
                  aria-hidden="true"
                  className="chamberPhotoBackdrop"
                  loading="eager"
                  decoding="async"
                />
                <div className="chamberShowcaseCopy">
                  <span className="showcaseEyebrow">
                    <Gavel size={13} /> Human vs Human · Judge-Led Floor
                  </span>
                  <h3>Live chambers built around real adjudication</h3>
                  <p>
                    Pair up in Asian or British Parliamentary rooms with
                    structured speaker timers, isolated private team prep rooms,
                    live POI tracking, and Judge rubric scorecards saved
                    straight to your club history.
                  </p>
                  {me && (
                    <div className="chamberShowcaseActions">
                      <MagneticWrap>
                        <Link
                          className="coralBtn"
                          href="/setup"
                          data-cursor="Debate"
                        >
                          Set up a debate
                        </Link>
                      </MagneticWrap>
                      <MagneticWrap>
                        <Link
                          className="glass"
                          href="/history"
                          data-cursor="View"
                        >
                          View round history
                        </Link>
                      </MagneticWrap>
                    </div>
                  )}
                </div>
                <div
                  className="chamberFeatureGrid"
                  aria-label="Platform highlights"
                >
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
            </FeatureCardReveal>

            <div className="editorialGrid">
              <FeatureCardReveal index={0} className="editorialCardWrap">
                <SpotlightLink
                  href="/motions?tab=prep"
                  theme="light"
                  className="editorialCard editorialHighlight"
                  data-cursor="Explore"
                >
                  <div className="editorialCardTop">
                    <span className="circleIcon warm">
                      <BookOpen size={20} />
                    </span>
                    <span className="editorialNum">01</span>
                  </div>
                  <div>
                    <span className="bentoTag warm">
                      Open to All · Research Prep
                    </span>
                    <h3>Motion Library &amp; Research Brief</h3>
                    <p>
                      Search 46,000+ real tournament motions and generate
                      grounded prep briefs with verified Wikipedia history,
                      Wikidata-checked key figures, and structured Gov &amp; Opp
                      cases.
                    </p>
                  </div>
                  <span className="editorialFootLink">
                    Explore motions &amp; prep <ChevronRight size={15} />
                  </span>
                </SpotlightLink>
              </FeatureCardReveal>

              <FeatureCardReveal index={1} className="editorialCardWrap">
                <SpotlightCard
                  as="article"
                  theme="light"
                  className="editorialCard"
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
              </FeatureCardReveal>

              <FeatureCardReveal index={2} className="editorialCardWrap">
                <SpotlightCard
                  as="article"
                  theme="light"
                  className="editorialCard"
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
                      Follow fellow debaters across IUB, publish your weekly
                      free hours for sparring rounds, and receive instant alerts
                      when your network is available to debate.
                    </p>
                  </div>
                  <span className="editorialMetaNote">
                    Available to signed-in IUBDC debaters
                  </span>
                </SpotlightCard>
              </FeatureCardReveal>
            </div>
          </section>

          {/* ACT 4 — INTERACTIVE MEDIA SHOWCASE: AUTHENTIC IUBDC PHOTOGRAPHY */}
          <section
            className="cinemaGallerySection"
            aria-label="Life at IUBDC photography showcase"
          >
            <div className="sectionHead homeSecHead cinemaGalleryHead">
              <div>
                <span className="homeSecKicker">Inside the Club</span>
                <WordsPullUpMultiStyle
                  className="cinemaSecHeadline"
                  segments={[
                    { text: "Debate floors," },
                    { text: "dialogue & community.", className: "secItalic" },
                  ]}
                />
                <p className="achieveSubtitle">
                  Authentic moments from DeBattle’26 parliamentary rounds,
                  International Women’s Day open dialogues, and our annual IUBDC
                  Iftar gathering.
                </p>
              </div>

              <div
                className="galleryFilterBar"
                role="tablist"
                aria-label="Filter club photography by event"
              >
                {CATEGORIES.map((cat) => {
                  const isActive = activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveCategory(cat)}
                      className={`galleryFilterBtn ${isActive ? "isActive" : ""}`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="galleryActiveTab"
                          className="galleryFilterPillBg"
                          transition={{
                            type: "spring",
                            stiffness: 380,
                            damping: 32,
                          }}
                        />
                      )}
                      <span className="galleryFilterLabel">{cat}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="cinemaGalleryGrid">
              {visiblePhotos.map((photo, idx) => (
                <ParallaxFrame
                  key={photo.id}
                  offset={photo.parallaxOffset}
                  className={`galleryTileWrap is-${photo.span}`}
                >
                  <FeatureCardReveal
                    index={idx % 3}
                    immediate={activeCategory !== "All"}
                    className="galleryTileInner"
                  >
                    <button
                      type="button"
                      className="galleryPhotoCard"
                      onClick={() => setLightboxId(photo.id)}
                      data-cursor="View"
                      aria-label={`View photograph: ${photo.title}`}
                    >
                      <div className="galleryPhotoMedia">
                        <img
                          src={photo.src}
                          alt={photo.title}
                          loading="eager"
                          decoding="async"
                          style={{ objectPosition: photo.objectPosition }}
                        />
                        <div
                          className="galleryPhotoGradient"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="galleryPhotoOverlay">
                        <span className="galleryEventBadge">
                          {photo.category}
                        </span>
                        <div className="galleryPhotoCaption">
                          <h3>{photo.title}</h3>
                          <p>{photo.caption}</p>
                        </div>
                      </div>
                    </button>
                  </FeatureCardReveal>
                </ParallaxFrame>
              ))}
            </div>
          </section>

          {/* ACT 5 — CURATED IUBDC ACHIEVEMENTS & MILESTONE COUNTERS */}
          <section
            className="achievementsSection"
            aria-label="IUBDC Achievements"
          >
            <div className="sectionHead homeSecHead">
              <div>
                <span className="homeSecKicker">Legacy &amp; Recognition</span>
                <WordsPullUpMultiStyle
                  className="cinemaSecHeadline"
                  segments={[
                    { text: "IUBDC" },
                    { text: "Achievements.", className: "secItalic" },
                  ]}
                />
                <p className="achieveSubtitle">
                  Landmark national and international titles representing
                  Independent University, Bangladesh.
                </p>
              </div>
            </div>

            <div className="achieveStatsStrip" aria-label="Verified milestones">
              <div className="achieveStatItem">
                <strong>
                  <CountUp to={2018} from={2008} separator="" duration={1} />
                </strong>
                <span>First Bangladeshi Asian Open Champions (UADC)</span>
              </div>
              <div className="achieveStatItem">
                <strong>
                  <CountUp to={300} from={180} duration={1.1} />+
                </strong>
                <span>Global Teams Faced at WUDC 2024 ESL Quarters</span>
              </div>
              <div className="achieveStatItem">
                <strong>
                  <CountUp to={2022} from={2012} separator="" duration={1} />
                </strong>
                <span>BDC Nationals Champions &amp; Best Speaker Sweep</span>
              </div>
              <div className="achieveStatItem">
                <strong>
                  <CountUp to={stats.size} separator="," duration={1.15} />
                </strong>
                <span>Tournament Motions in the Club Archive</span>
              </div>
            </div>

            <div className="achieveGroup">
              <div className="achieveGroupHead">
                <span className="achieveGroupPill intl">
                  <Globe size={13} /> International Recognition
                </span>
              </div>
              <div className="achieveGrid">
                <FeatureCardReveal index={0}>
                  <SpotlightCard
                    as="article"
                    theme="dark"
                    className="achieveCard achieveIntl"
                  >
                    <div className="achieveTop">
                      <span className="circleIcon goldRing">
                        <Crown size={22} />
                      </span>
                      <span className="achieveYear dark">
                        2018 · Bandung, Indonesia
                      </span>
                    </div>
                    <h3>United Asian Debate Championship (UADC)</h3>
                    <p className="achieveAward">Asian Open Champions</p>
                    <p className="achieveDesc">
                      Became the{" "}
                      <strong>first institution from Bangladesh</strong> ever to
                      win the Asian Open Championship title — a historic
                      defining milestone for the national debating community.
                    </p>
                  </SpotlightCard>
                </FeatureCardReveal>

                <FeatureCardReveal index={1}>
                  <SpotlightCard
                    as="article"
                    theme="dark"
                    className="achieveCard achieveIntl"
                  >
                    <div className="achieveTop">
                      <span className="circleIcon goldRing">
                        <Globe size={22} />
                      </span>
                      <span className="achieveYear dark">
                        2024 · 300+ Global Teams
                      </span>
                    </div>
                    <h3>World University Debate Championship (WUDC)</h3>
                    <p className="achieveAward">ESL Quarterfinalists</p>
                    <p className="achieveDesc">
                      Ahmad Tousif Jami &amp; Zobayer Ahmed advanced to the
                      global ESL Quarterfinals, defeating Princeton, Columbia,
                      Waterloo, Macquarie, and Victoria University of
                      Wellington.
                    </p>
                  </SpotlightCard>
                </FeatureCardReveal>
              </div>
            </div>

            <div className="achieveGroup">
              <div className="achieveGroupHead">
                <span className="achieveGroupPill natl">
                  <Award size={13} /> National Recognition
                </span>
              </div>
              <div className="achieveGrid">
                <FeatureCardReveal index={0}>
                  <SpotlightCard
                    as="article"
                    theme="light"
                    className="achieveCard achieveNatl"
                  >
                    <div className="achieveTop">
                      <span className="circleIcon forestRing">
                        <Award size={22} />
                      </span>
                      <span className="achieveYear">2022 · Nationals</span>
                    </div>
                    <h3>Bangladesh Debating Council Nationals</h3>
                    <p className="achieveAward">
                      National Champions · Best Speaker &amp; Finals Best
                      Speaker
                    </p>
                    <p className="achieveDesc">
                      Ahmad Tousif Jami &amp; Wasi Chowdhury defeated BRAC
                      University, IBA (DU), and NSU, with Jami sweeping both
                      Tournament and Final Round Best Speaker honors.
                    </p>
                  </SpotlightCard>
                </FeatureCardReveal>

                <FeatureCardReveal index={1}>
                  <SpotlightCard
                    as="article"
                    theme="light"
                    className="achieveCard achieveNatl"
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
                      Aarham Ferdous Khan &amp; Senin Chowdhury (4th Best
                      Speaker) reached the grand final, building on IUBDC’s
                      consistent national finals record.
                    </p>
                  </SpotlightCard>
                </FeatureCardReveal>
              </div>
            </div>
          </section>

          {/* ACT 6 — EXPLORE BY TOPIC (Classical Medallion Archive Gateway) */}
          <section
            className="topicSection"
            aria-label="Explore motions by topic"
          >
            <div className="spread row sectionHead homeSecHead">
              <div>
                <span className="homeSecKicker">Archive</span>
                <h2>Explore by topic</h2>
              </div>
              <Link href="/motions" data-cursor="Explore">
                Browse all {count(stats.size)} motions{" "}
                <ChevronRight size={16} />
              </Link>
            </div>
            <div className="topics homeTopics">
              {themes.map((title, i) => (
                <FeatureCardReveal key={title} index={i}>
                  <Link
                    href={"/motions?topic=" + encodeURIComponent(title)}
                    data-cursor="Discover"
                  >
                    <span className="topicArtBox" aria-hidden="true">
                      <span className={"drawing art" + i} />
                    </span>
                    <div className="topicCardFoot">
                      <div>
                        <h3>{title}</h3>
                        <small>
                          {count(
                            (stats.topics as Record<string, number>)[title] ||
                              0,
                          )}{" "}
                          motions
                        </small>
                      </div>
                      <ChevronRight size={17} />
                    </div>
                  </Link>
                </FeatureCardReveal>
              ))}
            </div>
          </section>
        </main>
      </div>

      {/* FULL-SCREEN INTERACTIVE PHOTO LIGHTBOX */}
      <AnimatePresence>
        {activePhoto && (
          <motion.div
            className="cinemaLightboxBackdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: EASE_SMOOTH }}
            onClick={() => setLightboxId(null)}
            role="dialog"
            aria-modal="true"
            aria-label={activePhoto.title}
          >
            <motion.div
              className="cinemaLightboxPanel"
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="cinemaLightboxTop">
                <div className="cinemaLightboxMeta">
                  <span className="galleryEventBadge">
                    {activePhoto.category}
                  </span>
                  <span className="cinemaLightboxCount">
                    {String(activePhotoIndex + 1).padStart(2, "0")} /{" "}
                    {String(visiblePhotos.length).padStart(2, "0")}
                  </span>
                </div>
                <button
                  type="button"
                  className="cinemaLightboxClose"
                  onClick={() => setLightboxId(null)}
                  aria-label="Close photograph viewer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="cinemaLightboxStage">
                <img src={activePhoto.src} alt={activePhoto.title} />
              </div>

              <div className="cinemaLightboxFoot">
                <div>
                  <h3>{activePhoto.title}</h3>
                  <p>{activePhoto.caption}</p>
                </div>
                <div className="cinemaLightboxNav">
                  <button
                    type="button"
                    aria-label="Previous photograph"
                    onClick={() => {
                      const prev =
                        (activePhotoIndex - 1 + visiblePhotos.length) %
                        visiblePhotos.length;
                      setLightboxId(visiblePhotos[prev].id);
                    }}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photograph"
                    onClick={() => {
                      const next =
                        (activePhotoIndex + 1) % visiblePhotos.length;
                      setLightboxId(visiblePhotos[next].id);
                    }}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
