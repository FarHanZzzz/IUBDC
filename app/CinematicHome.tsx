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
  ArrowUpRight,
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crown,
  Gavel,
  Globe,
  LibraryBig,
  LogIn,
  Medal,
  Mic,
  Pause,
  Play,
  Scale,
  Trophy,
  Users,
  X,
} from "lucide-react";
import stats from "./stats.json";
import { count } from "./library";
import { CountUp } from "./ReactBits";
import {
  AdaptiveCursor,
  BlurWordReveal,
  EASE_EDITORIAL,
  EASE_SMOOTH,
  FeatureCardReveal,
  HairlineDraw,
  MagneticWrap,
  ParallaxFrame,
  QClayLightCurtain,
  ScrollProgressLine,
  ScrollTextReveal,
  WordsPullUp,
  WordsPullUpMultiStyle,
} from "./MotionPrimitives";

type GalleryCategory =
  | "All"
  | "Awards & Finals"
  | "Debate Events"
  | "Women's Day"
  | "Iftaar";

interface GalleryPhoto {
  id: string;
  src: string;
  title: string;
  category: Exclude<GalleryCategory, "All">;
  caption: string;
  span: "feature" | "tall" | "standard";
  objectPosition: string;
  parallaxOffset: number;
}

interface AchievementMilestone {
  id: string;
  tabLabel: string;
  year: string;
  tier: "International" | "National";
  shortTitle: string;
  title: string;
  honor: string;
  location: string;
  speakers: string;
  desc: string;
  photo: string;
  photoPosition: string;
  photoLabel: string;
  icon: "crown" | "globe" | "award" | "medal";
  isPoster?: boolean;
}

interface TopicFolio {
  roman: string;
  title: string;
  artIndex?: number;
  icon?: "compass" | "scale";
  poeticLine: string;
  accent: string;
}

const TOPIC_FOLIOS: TopicFolio[] = [
  {
    roman: "I",
    title: "Politics",
    artIndex: 0,
    poeticLine:
      "Where power is weighed against conscience, and the consent of the governed is put on trial.",
    accent: "Statecraft & Civic Duty",
  },
  {
    roman: "II",
    title: "International Relations",
    artIndex: 1,
    poeticLine:
      "Diplomacy, sovereignty, and the fragile treaties that hold nations back from the brink.",
    accent: "Borders & Global Order",
  },
  {
    roman: "III",
    title: "Law",
    artIndex: 2,
    poeticLine:
      "The quiet architecture of justice—where rights, precedent, and mercy meet under scrutiny.",
    accent: "Justice & Jurisprudence",
  },
  {
    roman: "IV",
    title: "Economics",
    artIndex: 3,
    poeticLine:
      "Scarcity, labour, and the unseen choices that decide who thrives and who is left behind.",
    accent: "Markets & Human Welfare",
  },
  {
    roman: "V",
    title: "Philosophy",
    icon: "compass",
    poeticLine:
      "The Socratic heart of debate: questioning duty, truth, freedom, and what makes a good life.",
    accent: "Ethics & First Principles",
  },
  {
    roman: "VI",
    title: "Social Justice",
    icon: "scale",
    poeticLine:
      "Giving voice to the unseen, testing old hierarchies, and asking what fairness truly demands.",
    accent: "Dignity & Equality",
  },
];

const ACHIEVEMENTS: AchievementMilestone[] = [
  {
    id: "atn-bangla-2026",
    tabLabel: "ATN Bangla ’26",
    year: "2026”",
    tier: "National",
    shortTitle: "ATN Bangla 2026",
    title: "ATN Bangla Debate for Democracy",
    honor: "National Runner-Up",
    location: "Televised National Stage",
    speakers: "IUBDC National Squad",
    desc: "Under broadcast studio lights on Bangladesh’s foremost televised parliamentary stage, IUBDC stood in the grand final and lifted the Runner-Up trophy—carrying calm, reasoned civic argument into homes across the country.",
    photo: "/achievements/atn-bangla-2026.webp",
    photoPosition: "50% 50%",
    photoLabel: "ATN Bangla Debate for Democracy 2026 · Runner-Up",
    icon: "award",
    isPoster: true,
  },
  {
    id: "nsu-podium-2026",
    tabLabel: "NSU Podium ’26",
    year: "2026”",
    tier: "National",
    shortTitle: "NSU Podium 2026",
    title: "NSU Podium 2026",
    honor: "National Semi-Finalists",
    location: "Team IUB 1 · Inter-Varsity",
    speakers: "Aarham Khan & Senin Chowdhury",
    desc: "Advancing through a fiercely contested inter-varsity field, Team IUB 1—Aarham Khan and Senin Chowdhury—earned a place in the Semi-Finals of NSU Podium 2026 with incisive structure and steady composure.",
    photo: "/achievements/nsu-podium-2026.webp",
    photoPosition: "50% 50%",
    photoLabel: "NSU Podium 2026 · Team IUB 1 Semi-Finalists",
    icon: "medal",
    isPoster: true,
  },
  {
    id: "fibonacci-2026",
    tabLabel: "Fibonacci ’26",
    year: "2026”",
    tier: "International",
    shortTitle: "Fibonacci Int’l",
    title: "Fibonacci International",
    honor: "Bronze Medal",
    location: "International Honours",
    speakers: "Farhan Sadeque",
    desc: "Representing Independent University, Bangladesh on the international stage, Farhan Sadeque brought home the Bronze Medal at Fibonacci International—adding another proud chapter to IUBDC’s global standing.",
    photo: "/achievements/fibonacci-2026.webp",
    photoPosition: "50% 50%",
    photoLabel: "Fibonacci International · Bronze Medal",
    icon: "globe",
    isPoster: true,
  },
  {
    id: "shevolution-2026",
    tabLabel: "SHEVOLUTION ’26",
    year: "2026”",
    tier: "National",
    shortTitle: "SHEVOLUTION ’26",
    title: "SHEVOLUTION 2026",
    honor: "Grand Finalists (Novice)",
    location: "Team IUB 2 · Grand Final",
    speakers: "Ramisa Omar & Mahia Hussain",
    desc: "Stepping onto the grand final floor with remarkable poise, Team IUB 2—Ramisa Omar and Mahia Hussain—claimed their place in the Grand Final of SHEVOLUTION 2026, embodying the next generation of IUBDC speakers.",
    photo: "/achievements/shevolution-2026.webp",
    photoPosition: "50% 50%",
    photoLabel: "SHEVOLUTION 2026 · Team IUB 2 Grand Finalists",
    icon: "medal",
    isPoster: true,
  },
  {
    id: "uadc-2018",
    tabLabel: "UADC ’18",
    year: "2018”",
    tier: "International",
    shortTitle: "UADC 2018",
    title: "United Asian Debate Championship",
    honor: "Champions of Asia · Open",
    location: "Bandung, Indonesia",
    speakers: "IUBDC Open Champions",
    desc: "In Bandung, IUBDC became the first university from Bangladesh to claim the Asian Open Championship—proving that patient reasoning and steady poise can carry a campus voice across an entire continent.",
    photo: "/achievements/uadc-2018.webp",
    photoPosition: "50% 35%",
    photoLabel: "UADC ’18 · Champions of Asia",
    icon: "crown",
    isPoster: true,
  },
  {
    id: "wudc-2024",
    tabLabel: "WUDC ’24",
    year: "2024”",
    tier: "International",
    shortTitle: "WUDC 2024",
    title: "World University Debate Championship",
    honor: "ESL Quarterfinalists · Vietnam",
    location: "Ho Chi Minh City · 300+ Global Teams",
    speakers: "Ahmad Tousif Jami & Zobayer Ahmed",
    desc: "Among more than three hundred universities from across the world, Ahmad Tousif Jami and Zobayer Ahmed stood their ground through the ESL Quarterfinals—out-arguing Princeton, Columbia, Waterloo, Macquarie, and Victoria University of Wellington.",
    photo: "/achievements/wudc-2024.webp",
    photoPosition: "50% 40%",
    photoLabel: "WUDC 2024 Vietnam · ESL Quarter Finalists",
    icon: "globe",
    isPoster: true,
  },
  {
    id: "bdc-2022",
    tabLabel: "BDC ’22",
    year: "2022”",
    tier: "National",
    shortTitle: "BDC 2022",
    title: "Bangladesh Debating Council Nationals",
    honor: "National Champions · Best Speaker Sweep",
    location: "19th BDC-IUB Nationals · Dhaka",
    speakers: "Ahmad Tousif Jami & Wasi Chowdhury",
    desc: "Meeting BRAC University, IBA (University of Dhaka), and North South University on the national stage, Ahmad Tousif Jami and Wasi Chowdhury took the championship title, while Jami swept both Tournament and Final Round Best Speaker honours.",
    photo: "/achievements/bdc-2022.webp",
    photoPosition: "50% 50%",
    photoLabel: "19th BDC-IUB Nationals 2022 · National Champions",
    icon: "award",
    isPoster: true,
  },
  {
    id: "butex-2025",
    tabLabel: "BUTEX ’25",
    year: "2025”",
    tier: "National",
    shortTitle: "BUTEX 2025",
    title: "BUTEX Entwine 3.0 Inter-Varsity",
    honor: "National Runner-Up · 4th Best Speaker",
    location: "National Inter-Varsity",
    speakers: "Aarham Khan & Senin Chowdhury",
    desc: "Carrying forward a tradition of reaching grand finals year after year, Aarham Khan and Senin Chowdhury finished as National Runner-Up, with Senin named 4th Best Speaker of the tournament.",
    photo: "/achievements/butex-2025.webp",
    photoPosition: "50% 35%",
    photoLabel: "BUTEX Entwine 3.0 · Runner-Up",
    icon: "medal",
    isPoster: true,
  },
];

const ALL_HONOUR_POSTERS = ACHIEVEMENTS;

const CURATED_PHOTOS: GalleryPhoto[] = [
  {
    id: "grand-hall",
    src: "/achievements/grand-hall.webp",
    title: "Grand Auditorium — Closing & Award Ceremony",
    category: "Awards & Finals",
    caption:
      "A packed IUB auditorium celebrating the grand finals and award presentations of DeBattle 2.0.",
    span: "feature",
    objectPosition: "50% 44%",
    parallaxOffset: 16,
  },
  {
    id: "debate-floor",
    src: "/events/debate-floor.webp",
    title: "DeBattle ’26 — Parliamentary Floor",
    category: "Debate Events",
    caption:
      "A speaker holds the floor mid-round as the Opposition bench listens and the Adjudicator tracks clash.",
    span: "tall",
    objectPosition: "50% 22%",
    parallaxOffset: 22,
  },
  {
    id: "award-stage",
    src: "/achievements/award-stage.webp",
    title: "Closing Ceremony Stage & Dignitaries",
    category: "Awards & Finals",
    caption:
      "Faculty guests, tournament organizers, and IUBDC leadership on stage for the official awards ceremony.",
    span: "standard",
    objectPosition: "50% 35%",
    parallaxOffset: -16,
  },
  {
    id: "womens-day-podium",
    src: "/events/womens-day-podium.webp",
    title: "International Women’s Day — Podium Address",
    category: "Women's Day",
    caption:
      "Commanding the IUBDC lectern during the club’s International Women’s Day open dialogue.",
    span: "standard",
    objectPosition: "50% 20%",
    parallaxOffset: 14,
  },
  {
    id: "crest-presentation",
    src: "/achievements/crest-presentation.webp",
    title: "Award & Crest Presentation",
    category: "Awards & Finals",
    caption:
      "Honoring standout debaters and adjudicators on stage during the DeBattle closing ceremony.",
    span: "tall",
    objectPosition: "50% 22%",
    parallaxOffset: 20,
  },
  {
    id: "hall-ovation",
    src: "/achievements/hall-ovation.webp",
    title: "Finals Ovation in the Hall",
    category: "Awards & Finals",
    caption:
      "Cheers and applause erupting across the auditorium as finalists and award recipients are announced.",
    span: "standard",
    objectPosition: "50% 32%",
    parallaxOffset: -16,
  },
  {
    id: "debate-chamber",
    src: "/events/debate-chamber.webp",
    title: "Clash of Departments — Live Chamber",
    category: "Debate Events",
    caption:
      "Government and Opposition benches seated opposite the Adjudicator during inter-departmental rounds.",
    span: "feature",
    objectPosition: "50% 35%",
    parallaxOffset: 14,
  },
  {
    id: "womens-day-dialogue",
    src: "/events/womens-day-dialogue.webp",
    title: "Open Floor Dialogue & Perspectives",
    category: "Women's Day",
    caption:
      "Hands raised across the room during open floor engagement—candid discourse beyond the formal round.",
    span: "standard",
    objectPosition: "50% 30%",
    parallaxOffset: -14,
  },
  {
    id: "debattle-squad",
    src: "/achievements/debattle-squad.webp",
    title: "DeBattle 2.0 — Club Squad & Organizers",
    category: "Awards & Finals",
    caption:
      "IUBDC members, speakers, and volunteers gathered beneath the club banner after two intense days of debate.",
    span: "standard",
    objectPosition: "50% 28%",
    parallaxOffset: 16,
  },
  {
    id: "iftaar-community",
    src: "/events/iftaar-community.webp",
    title: "Annual IUBDC Iftar Celebration",
    category: "Iftaar",
    caption:
      "Current debaters, novices, and alumni coming together at Independent University, Bangladesh for our annual Iftar.",
    span: "feature",
    objectPosition: "50% 42%",
    parallaxOffset: 14,
  },
  {
    id: "womens-day-group",
    src: "/events/womens-day-group.webp",
    title: "Voices of IUBDC",
    category: "Women's Day",
    caption:
      "Members, speakers, and guests celebrating women’s leadership and solidarity in Bangladeshi university debating.",
    span: "standard",
    objectPosition: "50% 25%",
    parallaxOffset: -12,
  },
  {
    id: "debate-briefing",
    src: "/events/debate-briefing.webp",
    title: "Adjudication & Conduct Briefing",
    category: "Debate Events",
    caption:
      "Setting clear standards for respectful parliamentary conduct and constructive adjudication before round one.",
    span: "standard",
    objectPosition: "50% 24%",
    parallaxOffset: 14,
  },
];

const CATEGORIES: GalleryCategory[] = [
  "All",
  "Awards & Finals",
  "Debate Events",
  "Women's Day",
  "Iftaar",
];

function MilestoneIcon({ kind }: { kind: AchievementMilestone["icon"] }) {
  if (kind === "crown") return <Crown size={18} />;
  if (kind === "globe") return <Globe size={18} />;
  if (kind === "award") return <Award size={18} />;
  return <Medal size={18} />;
}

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

  // Auto-playing Controlled Milestones Slideshow
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [activeAchId, setActiveAchId] = useState<string>("uadc-2018");
  const [slidePaused, setSlidePaused] = useState(false);
  const [stageHovered, setStageHovered] = useState(false);
  const activeAchIndex = Math.max(
    0,
    ACHIEVEMENTS.findIndex((a) => a.id === activeAchId),
  );
  const activeAch = ACHIEVEMENTS[activeAchIndex] || ACHIEVEMENTS[0];

  const selectAchievement = (id: string, scrollToStage = false) => {
    setActiveAchId(id);
    if (scrollToStage && stageRef.current) {
      stageRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const stepAchievement = (delta: number) => {
    const nextIdx =
      (activeAchIndex + delta + ACHIEVEMENTS.length) % ACHIEVEMENTS.length;
    setActiveAchId(ACHIEVEMENTS[nextIdx].id);
  };

  // QClay #works-style Interactive Photo Showcase + Lightbox
  const [activeCategory, setActiveCategory] = useState<GalleryCategory>("All");
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [posterLightbox, setPosterLightbox] =
    useState<AchievementMilestone | null>(null);

  // Advance milestones slideshow automatically unless paused, hovered, lightbox open, or reduced-motion
  useEffect(() => {
    if (reduce || slidePaused || stageHovered || posterLightbox) return;
    const timer = window.setInterval(() => {
      setActiveAchId((prev) => {
        const idx = ACHIEVEMENTS.findIndex((a) => a.id === prev);
        const next = ((idx < 0 ? 0 : idx) + 1) % ACHIEVEMENTS.length;
        return ACHIEVEMENTS[next].id;
      });
    }, 5500);
    return () => window.clearInterval(timer);
  }, [reduce, slidePaused, stageHovered, posterLightbox]);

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
    if (!activePhoto && !posterLightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxId(null);
        setPosterLightbox(null);
      }
      if (activePhoto) {
        if (e.key === "ArrowRight") {
          const next = (activePhotoIndex + 1) % visiblePhotos.length;
          setLightboxId(visiblePhotos[next].id);
        }
        if (e.key === "ArrowLeft") {
          const prev =
            (activePhotoIndex - 1 + visiblePhotos.length) %
            visiblePhotos.length;
          setLightboxId(visiblePhotos[prev].id);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activePhoto, activePhotoIndex, visiblePhotos, posterLightbox]);

  return (
    <>
      <ScrollProgressLine />
      <AdaptiveCursor />

      {/* CONTINUOUS DARK PLUM 3D + QCLAY VALUE UNIVERSE */}
      <div className="cinemaDarkStage">
        {/* ACT 1 — TRUE 3D LAYERED SOCRATES HERO */}
        <section
          ref={heroRef}
          className="cinemaHero3D"
          onMouseMove={handleHeroMouseMove}
          onMouseLeave={handleHeroMouseLeave}
          aria-label="IUB Debate Club hero"
        >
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

          <div className="cinemaNoise" aria-hidden="true" />
          <div className="hero3dAtmosphere" aria-hidden="true" />

          <motion.div
            className="hero3dGhost"
            style={reduce ? undefined : { y: ghostY }}
            aria-hidden="true"
          >
            <span>ELENCHUS</span>
          </motion.div>

          <div className="wrap hero3dTopBar">
            <div className="homeEyebrow">
              <span className="homeRule" aria-hidden="true" />
              IUBDC · Independent University, Bangladesh
            </div>
          </div>

          <div className="hero3dStagePerspective">
            <motion.div
              className="hero3dStage"
              style={
                reduce
                  ? undefined
                  : { rotateX: stageRotateX, rotateY: stageRotateY }
              }
            >
              <motion.div
                className="hero3dWordBack"
                style={reduce ? undefined : { x: backWordX, y: backWordY }}
                aria-hidden="true"
              >
                <WordsPullUp text="Take" immediate />
              </motion.div>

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

              <motion.div
                className="hero3dWordFront"
                style={reduce ? undefined : { x: frontWordX, y: frontWordY }}
                aria-hidden="true"
              >
                <WordsPullUp text="the floor" delayOffset={0.18} immediate />
              </motion.div>

              <h1 className="srOnlyHeading">
                Take the floor — IUB Debate Club
              </h1>
            </motion.div>
          </div>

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
                AN ARGUMENT IS NOT A NOISE TO WIN A ROOM. IT IS A QUESTION HELD
                TO THE LIGHT UNTIL ONLY WHAT ENDURES REMAINS.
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

        {/* ACT 2 — SEAMLESSLY BLENDED 3D CLUB MANIFESTO (No Socratic Tradition Pill) */}
        <section
          ref={manifestoRef}
          className="blendedManifestoSection"
          aria-label="Philosophy of IUB Debate Club"
        >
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
                    { text: "Where honest questioning" },
                    {
                      text: "takes the parliamentary floor.",
                      className: "socraticItalic",
                    },
                    {
                      text: "From quiet inquiry to Bangladesh’s first Asian Open title.",
                    },
                  ]}
                />
              </div>

              <ScrollTextReveal
                className="blendedManifestoLead"
                text="Socrates never asked a question merely to silence the person standing across from him. He asked because an unexamined belief is an unfinished life. At Independent University, Bangladesh, we gather in that same spirit—listening as closely as an orchestra tunes before its opening note, answering doubt with evidence, and learning that the truest measure of any conviction is whether it can withstand an equal mind. Across 46,573 motions and every chamber we open, a speech is never mere performance; it is the craft of thinking aloud with courage."
              />

              {/* QClay-style Bracketed Architectural Rule Strip */}
              <div className="qclayBracketStrip">
                <HairlineDraw tone="dark" />
                <div className="qclayBracketGrid">
                  <span>[ FIRST IN BANGLADESH · UADC ’18 ]</span>
                  <span>[ {count(stats.size)} TOURNAMENT MOTIONS ]</span>
                  <span>[ LIVE JUDGE-LED CHAMBERS ]</span>
                </div>
                <HairlineDraw tone="dark" />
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

        {/* ACT 3 — QCLAY #VALUE ALTERNATING DARK GLASSMORPHIC PLATFORM ROWS */}
        <section
          id="platform"
          className="qclayValueSection"
          aria-label="The IUBDC Platform"
        >
          <div className="wrap qclayValueWrap">
            <div className="qclayValueHeader">
              <span className="qclayMonoBadge dark">THE CLUB PLATFORM ↳</span>
              <div className="qclayValueHeadline">
                <WordsPullUpMultiStyle
                  segments={[
                    { text: "Three movements," },
                    {
                      text: "one disciplined floor.",
                      className: "socraticItalic",
                    },
                  ]}
                />
              </div>
              <BlurWordReveal
                className="qclayValueSub"
                text="Like a chamber ensemble, a fine debate depends on timing, restraint, and the grace to listen before replying. Every room, archive, and ballot here honours the true cadence of parliamentary speech."
              />
            </div>

            <div className="qclayAltStack">
              {/* Row 01 — Text Left, Photo Right */}
              <FeatureCardReveal index={0}>
                <article className="qclayAltCard">
                  <div className="qclayAltCopy">
                    <div className="qclayAltTop">
                      <span className="qclayAltIcon">
                        <Gavel size={18} />
                      </span>
                      <span className="qclayAltIndex">01</span>
                    </div>
                    <h3>Live Parliamentary Chambers</h3>
                    <p>
                      Step into an Asian (3v3) or British Parliamentary (four
                      benches, eight voices) chamber where the bell keeps honest
                      measure, the opening and closing minutes stand protected,
                      and teams retreat into quiet private rooms to shape their
                      case before meeting a human Judge.
                    </p>
                    <ul className="qclayDeliverables">
                      <li>
                        <ArrowRight size={14} /> 7-min speeches &amp; protected
                        cues
                      </li>
                      <li>
                        <ArrowRight size={14} /> Isolated private team prep
                        rooms
                      </li>
                      <li>
                        <ArrowRight size={14} /> Live POI offer &amp; accept bar
                      </li>
                      <li>
                        <ArrowRight size={14} /> Judge rubrics saved to history
                      </li>
                    </ul>
                    {me ? (
                      <div className="qclayAltActions">
                        <Link
                          href="/setup"
                          className="cinemaPillCta isGold"
                          data-cursor="Debate"
                        >
                          <span>Set up a debate</span>
                          <span className="cinemaPillArrow" aria-hidden="true">
                            <ArrowRight size={15} />
                          </span>
                        </Link>
                        <Link
                          href="/history"
                          className="qclayTextLink"
                          data-cursor="View"
                        >
                          View round history <ArrowUpRight size={15} />
                        </Link>
                      </div>
                    ) : (
                      <span className="qclayAltFootNote">
                        [ SIGNED-IN IUBDC DEBATERS ]
                      </span>
                    )}
                  </div>
                  <div className="qclayAltMedia">
                    <img
                      src="/events/debate-chamber.webp"
                      alt="IUBDC live parliamentary debate chamber"
                      loading="eager"
                      decoding="async"
                    />
                  </div>
                </article>
              </FeatureCardReveal>

              {/* Row 02 — Photo Left, Text Right (QClay Alternating Rhythm) */}
              <FeatureCardReveal index={1}>
                <article className="qclayAltCard isReversed">
                  <div className="qclayAltMedia">
                    <img
                      src="/achievements/keynote-podium.webp"
                      alt="Speaker addressing the hall at the IUBDC podium"
                      loading="eager"
                      decoding="async"
                      style={{ objectPosition: "50% 22%" }}
                    />
                  </div>
                  <div className="qclayAltCopy">
                    <div className="qclayAltTop">
                      <span className="qclayAltIcon isWarm">
                        <BookOpen size={18} />
                      </span>
                      <span className="qclayAltIndex">02</span>
                    </div>
                    <h3>Motion Library &amp; Research Brief</h3>
                    <p>
                      Every motion in our archive carries the weight of real
                      history and living consequence. Study {count(stats.size)}{" "}
                      tournament motions across statecraft, law, philosophy, and
                      economics—and trace the historical threads and human
                      figures behind a prompt before you ever rise to speak.
                    </p>
                    <ul className="qclayDeliverables">
                      <li>
                        <ArrowRight size={14} /> {count(stats.size)} indexed
                        tournament motions
                      </li>
                      <li>
                        <ArrowRight size={14} /> Historical &amp; key-figure
                        context
                      </li>
                      <li>
                        <ArrowRight size={14} /> Structured Gov &amp; Opp case
                        angles
                      </li>
                      <li>
                        <ArrowRight size={14} /> Open to all students &amp;
                        guests
                      </li>
                    </ul>
                    <div className="qclayAltActions">
                      <Link
                        href="/motions?tab=prep"
                        className="cinemaPillCta isGold"
                        data-cursor="Explore"
                      >
                        <span>Explore motions &amp; prep</span>
                        <span className="cinemaPillArrow" aria-hidden="true">
                          <ArrowRight size={15} />
                        </span>
                      </Link>
                    </div>
                  </div>
                </article>
              </FeatureCardReveal>

              {/* Row 03 — Text Left, Photo Right */}
              <FeatureCardReveal index={2}>
                <article className="qclayAltCard">
                  <div className="qclayAltCopy">
                    <div className="qclayAltTop">
                      <span className="qclayAltIcon">
                        <Users size={18} />
                      </span>
                      <span className="qclayAltIndex">03</span>
                    </div>
                    <h3>Tournaments &amp; Sparring Roster</h3>
                    <p>
                      No orator grows in solitude. Meet fellow IUB debaters when
                      their hours are free, follow the voices that sharpen your
                      own, enter internal draws, and keep an honest ledger of
                      every speech delivered and every ballot adjudicated.
                    </p>
                    <ul className="qclayDeliverables">
                      <li>
                        <ArrowRight size={14} /> Internal club draws &amp;
                        tournaments
                      </li>
                      <li>
                        <ArrowRight size={14} /> Personal W/L &amp; judging
                        analytics
                      </li>
                      <li>
                        <ArrowRight size={14} /> Follow debaters &amp; live
                        alerts
                      </li>
                      <li>
                        <ArrowRight size={14} /> Weekly sparring availability
                        slots
                      </li>
                    </ul>
                    <span className="qclayAltFootNote">
                      [ AVAILABLE TO SIGNED-IN MEMBERS ]
                    </span>
                  </div>
                  <div className="qclayAltMedia">
                    <img
                      src="/events/debate-floor.webp"
                      alt="DeBattle parliamentary speaker taking the floor"
                      loading="eager"
                      decoding="async"
                      style={{ objectPosition: "50% 20%" }}
                    />
                  </div>
                </article>
              </FeatureCardReveal>
            </div>
          </div>

          {/* SIGNATURE QCLAY GLOWING V-CURTAIN TRANSITION INTO LIGHT LAVENDER */}
          <QClayLightCurtain />
        </section>
      </div>

      {/* LIGHT LAVENDER CANVAS (#F4F1FA) */}
      <div className="homeCanvas cinemaCanvas">
        <main className="wrap homeMain cinemaMain qclayLightMain">
          {/* ACT 4 — QCLAY #OFFICES INTERACTIVE FULL-BLEED ACHIEVEMENTS STAGE + #AWARDS LEDGER */}
          <section
            className="qclayAchievementsSection"
            aria-label="IUBDC Achievements"
          >
            <div className="qclaySplitHead">
              <div>
                <span className="qclayMonoBadge light">
                  LEGACY &amp; RECOGNITION ↳
                </span>
                <WordsPullUpMultiStyle
                  className="cinemaSecHeadline"
                  segments={[
                    { text: "Milestones won on" },
                    {
                      text: "national & global stages.",
                      className: "secItalic",
                    },
                  ]}
                />
              </div>
              <BlurWordReveal
                className="cinemaSecLead"
                text="Greatness in debate is rarely loud. It is forged in late-evening prep rooms, carried across borders, and proved in the quiet breath before a final reply—select any milestone below."
              />
            </div>

            {/* Auto-Playing Controlled Milestones Slideshow Stage */}
            <div
              ref={stageRef}
              className={`qclayStageCard ${activeAch.isPoster ? "isPosterStage" : ""}`}
              onMouseEnter={() => setStageHovered(true)}
              onMouseLeave={() => setStageHovered(false)}
            >
              <AnimatePresence mode="wait">
                <motion.img
                  key={activeAch.id}
                  src={activeAch.photo}
                  alt={activeAch.photoLabel}
                  className={`qclayStageBgImg ${activeAch.isPoster ? "isAmbientBlur" : ""}`}
                  style={{ objectPosition: activeAch.photoPosition }}
                  initial={reduce ? false : { opacity: 0, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reduce ? undefined : { opacity: 0 }}
                  transition={{ duration: 0.65, ease: EASE_SMOOTH }}
                  loading="eager"
                  decoding="async"
                />
              </AnimatePresence>
              <div className="qclayStageScrim" aria-hidden="true" />
              <div className="qclayStageMidRule" aria-hidden="true" />

              <div className="qclayStageTopRow">
                <span className="qclayStageCaptionPill">
                  <strong>
                    {String(activeAchIndex + 1).padStart(2, "0")} /{" "}
                    {String(ACHIEVEMENTS.length).padStart(2, "0")}
                  </strong>
                  <span>{activeAch.photoLabel}</span>
                </span>
                <span
                  className={`qclayStageTierPill is-${activeAch.tier.toLowerCase()}`}
                >
                  <MilestoneIcon kind={activeAch.icon} />
                  {activeAch.tier} Recognition
                </span>
              </div>

              <div className="qclayStageBottomGrid">
                <div className="qclayStageHeroTitleCol">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeAch.id}
                      className="qclayStageHeroStack"
                      initial={reduce ? false : { opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduce ? undefined : { opacity: 0, y: -10 }}
                      transition={{ duration: 0.45, ease: EASE_EDITORIAL }}
                    >
                      {activeAch.isPoster && (
                        <button
                          type="button"
                          className="qclayStagePosterFrame"
                          onClick={() => setPosterLightbox(activeAch)}
                          data-cursor="View"
                          aria-label={`Inspect full poster: ${activeAch.title}`}
                        >
                          <img
                            src={activeAch.photo}
                            alt={activeAch.photoLabel}
                            loading="eager"
                          />
                          <span className="qclayStagePosterHint">
                            Full poster <ArrowUpRight size={13} />
                          </span>
                        </button>
                      )}
                      <div>
                        <span className="qclayStageHonorBadge">
                          <MilestoneIcon kind={activeAch.icon} />
                          {activeAch.honor}
                        </span>
                        <h2 className="qclayStageBigTitle">
                          {activeAch.shortTitle}
                        </h2>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Compact Bottom-Right Description Card with Slideshow Controls */}
                <div className="qclayStageBento isCompactSlideshow">
                  {!reduce && !slidePaused && !stageHovered && !posterLightbox && (
                    <motion.span
                      key={activeAch.id}
                      className="qclaySlideProgressBar"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 5.5, ease: "linear" }}
                      aria-hidden="true"
                    />
                  )}

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeAch.id}
                      className="qclayStageBentoBody"
                      initial={reduce ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduce ? undefined : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.32, ease: EASE_SMOOTH }}
                    >
                      <div className="qclayStageBentoMeta">
                        <strong>{activeAch.title}</strong>
                        <span>
                          {activeAch.location} · {activeAch.speakers}
                        </span>
                      </div>
                      <p>{activeAch.desc}</p>
                    </motion.div>
                  </AnimatePresence>

                  <div className="qclaySlideFooterBar">
                    <div
                      className="qclaySlideDots"
                      role="tablist"
                      aria-label="Milestone slideshow progress"
                    >
                      {ACHIEVEMENTS.map((item, idx) => (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={item.id === activeAch.id}
                          aria-label={`Slide ${idx + 1}: ${item.title}`}
                          onClick={() => selectAchievement(item.id)}
                          className={`qclaySlideDot ${item.id === activeAch.id ? "isActive" : ""}`}
                        />
                      ))}
                    </div>

                    <div className="qclayStageArrows">
                      <button
                        type="button"
                        aria-label="Previous milestone"
                        onClick={() => stepAchievement(-1)}
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <button
                        type="button"
                        aria-label={
                          slidePaused ? "Play slideshow" : "Pause slideshow"
                        }
                        onClick={() => setSlidePaused((p) => !p)}
                      >
                        {slidePaused ? <Play size={14} /> : <Pause size={14} />}
                      </button>
                      <button
                        type="button"
                        aria-label="Next milestone"
                        onClick={() => stepAchievement(1)}
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Official Club Honours Poster Gallery (All 8 Official Posters + Full-Screen Lightbox) */}
            <div className="honours2026Wrap">
              <div className="qclayLedgerHead">
                <span className="qclayMonoBadge light">
                  OFFICIAL HONOURS GALLERY ↳
                </span>
                <span className="qclayLedgerHint">
                  Select any poster to spotlight it &amp; view in full screen
                </span>
              </div>
              <div className="honours2026Grid">
                {ALL_HONOUR_POSTERS.map((item, i) => {
                  const isActive = activeAch.id === item.id;
                  return (
                    <FeatureCardReveal key={item.id} index={i % 4}>
                      <button
                        type="button"
                        className={`honourPosterCard ${isActive ? "isActive" : ""}`}
                        onClick={() => {
                          selectAchievement(item.id);
                          setPosterLightbox(item);
                        }}
                        data-cursor="View"
                        aria-label={`View ${item.title} achievement poster`}
                      >
                        <div className="honourPosterTopRow">
                          <span
                            className={`honourTierTag is-${item.tier.toLowerCase()}`}
                          >
                            {item.tier}
                          </span>
                          <span className="honourYearTag">{item.year}</span>
                        </div>
                        <div className="honourPosterMedia">
                          <img
                            src={item.photo}
                            alt={item.photoLabel}
                            loading="eager"
                            decoding="async"
                          />
                        </div>
                        <div className="honourPosterMeta">
                          <span className="honourPosterHonorPill">
                            <MilestoneIcon kind={item.icon} />
                            {item.honor}
                          </span>
                          <h3>{item.title}</h3>
                          <small>{item.speakers}</small>
                        </div>
                        <span
                          className="honourPosterAccentBar"
                          aria-hidden="true"
                        />
                      </button>
                    </FeatureCardReveal>
                  );
                })}
              </div>
            </div>

            {/* QClay #awards-style Hairline Recognition Ledger */}
            <div className="qclayAwardsLedger">
              <div className="qclayLedgerHead">
                <span className="qclayMonoBadge light">
                  RECOGNITION LEDGER ↓
                </span>
                <span className="qclayLedgerHint">
                  Click any milestone to spotlight its poster above
                </span>
              </div>
              <HairlineDraw tone="light" />
              {ACHIEVEMENTS.map((item) => {
                const isSelected = item.id === activeAch.id;
                return (
                  <div key={item.id} className="qclayLedgerRowWrap">
                    <button
                      type="button"
                      className={`qclayLedgerRow ${isSelected ? "isSelected" : ""}`}
                      onClick={() => selectAchievement(item.id, true)}
                      data-cursor="View"
                    >
                      <span className="qclayLedgerAccent" aria-hidden="true" />
                      <span className="qclayLedgerYear">{item.year}</span>
                      <span className="qclayLedgerBadge">
                        <MilestoneIcon kind={item.icon} />
                      </span>
                      <span className="qclayLedgerMain">
                        <strong>{item.title}</strong>
                        <small>
                          {item.tier} · {item.location}
                        </small>
                      </span>
                      <span className="qclayLedgerHonor">
                        <span
                          className={`qclayLedgerHonorPill is-${item.tier.toLowerCase()}`}
                        >
                          {item.honor}
                        </span>
                        <small>{item.speakers}</small>
                      </span>
                      <span className="qclayLedgerArrow" aria-hidden="true">
                        <ArrowUpRight size={17} />
                      </span>
                    </button>
                    <HairlineDraw tone="light" />
                  </div>
                );
              })}
            </div>
          </section>

          {/* ACT 5 — QCLAY #WORKS STICKY-LEFT-RAIL ASYMMETRIC CLUB GALLERY */}
          <section
            className="qclayWorksSection"
            aria-label="Life at IUBDC photography showcase"
          >
            <div className="qclayWorksLayout">
              {/* Sticky Left Editorial Rail */}
              <div className="qclayWorksRail">
                <span className="qclayMonoBadge light">INSIDE THE CLUB ↳</span>
                <WordsPullUpMultiStyle
                  className="qclayWorksRailTitle"
                  segments={[
                    { text: "Built around every round," },
                    { text: "stage & gathering.", className: "secItalic" },
                  ]}
                />
                <p className="qclayWorksRailDesc">
                  Between the opening motion and the closing applause live the
                  moments that make a debating society feel like home—heated
                  rounds, quiet reflection, shared Iftar tables, and voices
                  raised in good faith.
                </p>

                <div
                  className="qclayRailFilters"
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
                        className={`qclayRailFilterBtn ${isActive ? "isActive" : ""}`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="qclayRailActivePill"
                            className="qclayRailFilterBg"
                            transition={{
                              type: "spring",
                              stiffness: 380,
                              damping: 32,
                            }}
                          />
                        )}
                        <span className="qclayRailFilterLabel">{cat}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Asymmetric Editorial Photo Grid (QClay #works Rhythm) */}
              <div className="qclayWorksGrid">
                {visiblePhotos.map((photo, idx) => (
                  <ParallaxFrame
                    key={photo.id}
                    offset={photo.parallaxOffset}
                    className={`qclayWorkTile is-${photo.span}`}
                  >
                    <FeatureCardReveal
                      index={idx % 3}
                      immediate={activeCategory !== "All"}
                      className="qclayWorkTileInner"
                    >
                      <button
                        type="button"
                        className="qclayWorkCard"
                        onClick={() => setLightboxId(photo.id)}
                        data-cursor="View"
                        aria-label={`View photograph: ${photo.title}`}
                      >
                        <div className="qclayWorkMedia">
                          <img
                            src={photo.src}
                            alt={photo.title}
                            loading="eager"
                            decoding="async"
                            style={{ objectPosition: photo.objectPosition }}
                          />
                        </div>
                        <div className="qclayWorkMeta">
                          <div className="qclayWorkTitleRow">
                            <span className="qclayWorkTitle">
                              ↳ {photo.title}
                            </span>
                            <span className="qclayWorkCat">
                              {photo.category}
                            </span>
                          </div>
                          <p className="qclayWorkCaption">{photo.caption}</p>
                        </div>
                      </button>
                    </FeatureCardReveal>
                  </ParallaxFrame>
                ))}
              </div>
            </div>
          </section>

          {/* ACT 6 — EXPLORE BY TOPIC (Choreographed Left-to-Right Editorial Showcase) */}
          <section
            className="topicShowcaseSection"
            aria-label="Explore motions by topic"
          >
            <HairlineDraw tone="light" className="qclayTopicTopRule" />
            <div className="topicShowcaseHead">
              <div>
                <WordsPullUpMultiStyle
                  className="cinemaSecHeadline"
                  segments={[
                    { text: "Explore the archive" },
                    { text: "by discipline.", className: "secItalic" },
                  ]}
                />
                <p className="topicShowcaseLead">
                  Every great debate begins in a tradition of thought. Hover a
                  discipline to pause the movement and step directly into its
                  motions.
                </p>
              </div>
              <MagneticWrap>
                <Link
                  href="/motions"
                  className="topicBrowseAllBtn"
                  data-cursor="Explore"
                >
                  <span>Browse all {count(stats.size)} motions</span>
                  <ArrowRight size={16} />
                </Link>
              </MagneticWrap>
            </div>

            {/* Smooth Left-to-Right Animated Discipline Ribbon (pauses gracefully on hover) */}
            <motion.div
              className="topicDriftViewport"
              initial={reduce ? false : { opacity: 0, x: -48 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.85, ease: EASE_EDITORIAL }}
            >
              <div className="topicDriftTrack">
                {[...TOPIC_FOLIOS, ...TOPIC_FOLIOS].map((topic, idx) => {
                  const total =
                    (stats.topics as Record<string, number>)[topic.title] || 0;
                  const sharePct = Math.min(
                    100,
                    Math.max(18, Math.round((total / 22000) * 100)),
                  );
                  const isDup = idx >= TOPIC_FOLIOS.length;
                  return (
                    <Link
                      key={`${topic.title}-${idx}`}
                      href={"/motions?topic=" + encodeURIComponent(topic.title)}
                      className="topicFolioCard"
                      data-cursor="Discover"
                      aria-hidden={isDup || undefined}
                      tabIndex={isDup ? -1 : undefined}
                    >
                      <div className="topicFolioTop">
                        <span className="topicFolioRoman">{topic.roman}</span>
                        <span className="topicFolioAccent">{topic.accent}</span>
                      </div>

                      <div className="topicFolioVisual">
                        <div className="topicFolioEmblemRing">
                          {topic.artIndex !== undefined ? (
                            <span
                              className={"drawing art" + topic.artIndex}
                              aria-hidden="true"
                            />
                          ) : topic.icon === "compass" ? (
                            <Compass size={34} strokeWidth={1.5} />
                          ) : (
                            <Scale size={34} strokeWidth={1.5} />
                          )}
                        </div>
                      </div>

                      <div className="topicFolioBody">
                        <h3>{topic.title}</h3>
                        <p>{topic.poeticLine}</p>
                      </div>

                      <div className="topicFolioFoot">
                        <div className="topicFolioMeterWrap">
                          <div className="topicFolioCountRow">
                            <strong>{count(total)} motions</strong>
                            <span className="topicFolioCta">
                              Enter <ArrowRight size={14} />
                            </span>
                          </div>
                          <span
                            className="topicFolioMeterTrack"
                            aria-hidden="true"
                          >
                            <span
                              className="topicFolioMeterFill"
                              style={{ width: `${sharePct}%` }}
                            />
                          </span>
                        </div>
                      </div>
                      <span className="topicFolioHighlightBar" aria-hidden="true" />
                    </Link>
                  );
                })}
              </div>
            </motion.div>

            {/* Quick-Jump Accessible Discipline Pills */}
            <div
              className="topicQuickPills"
              aria-label="Direct topic shortcuts"
            >
              {TOPIC_FOLIOS.map((t) => (
                <Link
                  key={t.title}
                  href={"/motions?topic=" + encodeURIComponent(t.title)}
                  className="topicQuickPill"
                  data-cursor="Discover"
                >
                  <span>{t.roman}</span>
                  <strong>{t.title}</strong>
                  <small>
                    {count(
                      (stats.topics as Record<string, number>)[t.title] || 0,
                    )}
                  </small>
                </Link>
              ))}
            </div>
          </section>
        </main>
      </div>

      {/* FULL-SCREEN INTERACTIVE ACHIEVEMENT POSTER LIGHTBOX */}
      <AnimatePresence>
        {posterLightbox && (
          <motion.div
            className="cinemaLightboxBackdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: EASE_SMOOTH }}
            onClick={() => setPosterLightbox(null)}
            role="dialog"
            aria-modal="true"
            aria-label={posterLightbox.title}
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
                    {posterLightbox.tier} · {posterLightbox.honor}
                  </span>
                </div>
                <button
                  type="button"
                  className="cinemaLightboxClose"
                  onClick={() => setPosterLightbox(null)}
                  aria-label="Close achievement poster"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="cinemaLightboxStage">
                <img
                  src={posterLightbox.photo}
                  alt={posterLightbox.photoLabel}
                />
              </div>
              <div className="cinemaLightboxFoot">
                <div>
                  <h3>{posterLightbox.title}</h3>
                  <p>
                    <strong>{posterLightbox.speakers}</strong> —{" "}
                    {posterLightbox.desc}
                  </p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
