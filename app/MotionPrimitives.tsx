"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";

export const EASE_EDITORIAL = [0.16, 1, 0.3, 1] as const;
export const EASE_SMOOTH = [0.22, 1, 0.36, 1] as const;

/**
 * Thin 2px Warm Gold scroll progress bar pinned to top of viewport.
 * GPU-only scaleX transform; auto-hidden under prefers-reduced-motion.
 */
export function ScrollProgressLine() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 32,
    restDelta: 0.001,
  });
  const reduce = useReducedMotion();
  if (reduce) return null;

  return (
    <motion.div
      aria-hidden="true"
      className="cinemaProgressBar"
      style={{ scaleX }}
    />
  );
}

/**
 * Desktop-only adaptive cursor that follows pointer with spring physics
 * and morphs into contextual editorial pills ("Explore", "View", "Discover")
 * when hovering elements tagged with data-cursor.
 * Never blocks clicks, auto-disables on touch devices & reduced motion.
 */
export function AdaptiveCursor() {
  const reduce = useReducedMotion();
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [label, setLabel] = useState("");
  const [interactive, setInteractive] = useState(false);

  const mouseX = useMotionValue(-100);
  const mouseY = useMotionValue(-100);
  const x = useSpring(mouseX, { stiffness: 420, damping: 36, mass: 0.45 });
  const y = useSpring(mouseY, { stiffness: 420, damping: 36, mass: 0.45 });

  useEffect(() => {
    if (reduce || typeof window === "undefined") return;
    const checkDesktop = () =>
      window.matchMedia?.("(hover: hover) and (pointer: fine)").matches &&
      window.innerWidth >= 1024;
    const applyEnabled = () => {
      const ok = checkDesktop();
      setEnabled(ok);
      if (!ok) {
        setVisible(false);
        setLabel("");
        setInteractive(false);
      }
    };
    applyEnabled();
    window.addEventListener("resize", applyEnabled, { passive: true });
    if (!checkDesktop()) {
      return () => window.removeEventListener("resize", applyEnabled);
    }

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
      if (!visible) setVisible(true);

      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Keep inputs/text fields clean and unobtrusive
      if (target.closest("input, textarea, select")) {
        setLabel("");
        setInteractive(false);
        return;
      }

      const cursorHost = target.closest<HTMLElement>("[data-cursor]");
      if (cursorHost) {
        setLabel(cursorHost.getAttribute("data-cursor") || "");
        setInteractive(true);
        return;
      }

      const clickable = target.closest("a, button");
      setLabel("");
      setInteractive(Boolean(clickable));
    };

    const onLeave = () => {
      setVisible(false);
      setLabel("");
      setInteractive(false);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    return () => {
      window.removeEventListener("resize", applyEnabled);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, [reduce, mouseX, mouseY, visible]);

  if (!enabled || reduce) return null;

  const hasLabel = label.length > 0;

  return (
    <motion.div
      aria-hidden="true"
      className={`cinemaCursor ${hasLabel ? "isLabeled" : ""} ${interactive ? "isInteractive" : ""}`}
      style={{ x, y }}
      animate={{
        opacity: visible ? 1 : 0,
        scale: hasLabel ? 1 : interactive ? 1.45 : 1,
      }}
      transition={{ duration: 0.18, ease: EASE_SMOOTH }}
    >
      {hasLabel && <span>{label}</span>}
    </motion.div>
  );
}

/**
 * Subtle magnetic pointer pull on desktop fine pointers.
 */
export function MagneticWrap({
  children,
  strength = 0.22,
  className = "",
}: {
  children: ReactNode;
  strength?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduce = useReducedMotion();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 260, damping: 20, mass: 0.3 });
  const y = useSpring(rawY, { stiffness: 260, damping: 20, mass: 0.3 });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduce || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    rawX.set(Math.max(-9, Math.min(9, dx)));
    rawY.set(Math.max(-7, Math.min(7, dy)));
  };

  const handleLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <motion.div
      ref={ref}
      className={`magneticWrap ${className}`.trim()}
      style={reduce ? undefined : { x, y }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
    >
      {children}
    </motion.div>
  );
}

/**
 * Adapted from Prisma WordsPullUp: masked word-by-word editorial pull-up.
 */
export function WordsPullUp({
  text,
  className = "",
  delayOffset = 0,
  immediate = false,
}: {
  text: string;
  className?: string;
  delayOffset?: number;
  immediate?: boolean;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -8% 0px" });
  const reduce = useReducedMotion();
  const active = immediate || inView;
  const words = text.split(" ").filter(Boolean);

  if (reduce) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span ref={ref} className={`wordsPullUp ${className}`.trim()}>
      {words.map((word, i) => (
        <span key={`${word}-${i}`} className="wordMask">
          <motion.span
            initial={{ y: "105%", opacity: 0 }}
            animate={active ? { y: "0%", opacity: 1 } : { y: "105%", opacity: 0 }}
            transition={{
              delay: delayOffset + i * 0.075,
              duration: 0.82,
              ease: EASE_EDITORIAL,
            }}
            className="wordInner"
          >
            {word}
          </motion.span>
        </span>
      ))}
    </span>
  );
}

/**
 * Adapted from Prisma WordsPullUpMultiStyle: mixed roman & italic serif
 * editorial statements with masked word-by-word pull-up.
 */
export function WordsPullUpMultiStyle({
  segments,
  className = "",
}: {
  segments: { text: string; className?: string }[];
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });
  const reduce = useReducedMotion();

  const words: { text: string; className?: string }[] = [];
  segments.forEach((seg) => {
    seg.text
      .split(" ")
      .filter(Boolean)
      .forEach((w) => words.push({ text: w, className: seg.className }));
  });

  if (reduce) {
    return (
      <div className={`multiPullUp ${className}`.trim()}>
        {segments.map((seg, i) => (
          <span key={i} className={seg.className}>
            {seg.text}{" "}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div ref={ref} className={`multiPullUp ${className}`.trim()}>
      {words.map((w, i) => (
        <span key={`${w.text}-${i}`} className="wordMask">
          <motion.span
            initial={{ y: "105%", opacity: 0 }}
            animate={inView ? { y: "0%", opacity: 1 } : { y: "105%", opacity: 0 }}
            transition={{
              delay: i * 0.045,
              duration: 0.78,
              ease: EASE_EDITORIAL,
            }}
            className={`wordInner ${w.className || ""}`.trim()}
          >
            {w.text}
          </motion.span>
        </span>
      ))}
    </div>
  );
}

function ScrollWord({
  word,
  progress,
  range,
}: {
  word: string;
  progress: MotionValue<number>;
  range: [number, number];
}) {
  const opacity = useTransform(progress, range, [0.22, 1]);
  return (
    <motion.span className="scrollRevealWord" style={{ opacity }}>
      {word}{" "}
    </motion.span>
  );
}

/**
 * Adapted from Prisma ScrollTextReveal: scroll-scrubbed word opacity reveal
 * so reading the club manifesto illuminates progressively as you scroll.
 */
export function ScrollTextReveal({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const ref = useRef<HTMLParagraphElement | null>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 0.88", "end 0.42"],
  });

  const words = text.split(" ").filter(Boolean);

  if (reduce) {
    return <p className={className}>{text}</p>;
  }

  return (
    <p ref={ref} className={className}>
      {words.map((word, i) => {
        const start = i / words.length;
        const end = Math.min(1, start + 1 / Math.max(words.length * 0.55, 1));
        return (
          <ScrollWord
            key={`${word}-${i}`}
            word={word}
            progress={scrollYProgress}
            range={[start, end]}
          />
        );
      })}
    </p>
  );
}

/**
 * Adapted from Prisma FeatureCard: staggered subtle scale-and-rise reveal.
 */
export function FeatureCardReveal({
  children,
  index = 0,
  className = "",
  immediate = false,
}: {
  children: ReactNode;
  index?: number;
  className?: string;
  immediate?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, amount: "some" });
  const reduce = useReducedMotion();
  const visible = immediate || inView;

  if (reduce) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      ref={ref}
      initial={{ scale: 0.96, opacity: 0, y: 18 }}
      animate={
        visible
          ? { scale: 1, opacity: 1, y: 0 }
          : { scale: 0.96, opacity: 0, y: 18 }
      }
      transition={{
        delay: index * 0.08,
        duration: 0.65,
        ease: EASE_SMOOTH,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Scroll-driven parallax container for multi-speed editorial depth.
 */
export function ParallaxFrame({
  children,
  offset = 28,
  className = "",
  style,
}: {
  children: ReactNode;
  offset?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], [offset, -offset]);

  return (
    <motion.div
      ref={ref}
      className={className}
      style={reduce ? style : { ...style, y }}
    >
      {children}
    </motion.div>
  );
}

/**
 * QClay-inspired 1px hairline rule that draws across horizontally on enter.
 */
export function HairlineDraw({
  tone = "light",
  className = "",
}: {
  tone?: "light" | "dark";
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, amount: "some" });
  const reduce = useReducedMotion();

  return (
    <motion.div
      ref={ref}
      aria-hidden="true"
      className={`qclayHairline is-${tone} ${className}`.trim()}
      initial={reduce ? false : { scaleX: 0 }}
      animate={inView ? { scaleX: 1 } : { scaleX: 0 }}
      transition={{ duration: 0.9, ease: EASE_EDITORIAL }}
    />
  );
}

/**
 * QClay-inspired staggered blur-to-sharp word reveal for editorial copy.
 */
export function BlurWordReveal({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const ref = useRef<HTMLParagraphElement | null>(null);
  const inView = useInView(ref, { once: true, amount: "some" });
  const reduce = useReducedMotion();
  const words = text.split(" ").filter(Boolean);

  if (reduce) {
    return <p className={className}>{text}</p>;
  }

  return (
    <p ref={ref} className={className}>
      {words.map((word, i) => (
        <motion.span
          key={`${word}-${i}`}
          className="qclayBlurWord"
          initial={{ opacity: 0, filter: "blur(7px)", y: 8 }}
          animate={
            inView
              ? { opacity: 1, filter: "blur(0px)", y: 0 }
              : { opacity: 0, filter: "blur(7px)", y: 8 }
          }
          transition={{
            delay: Math.min(i * 0.025, 0.55),
            duration: 0.55,
            ease: EASE_SMOOTH,
          }}
        >
          {word}{" "}
        </motion.span>
      ))}
    </p>
  );
}

/**
 * QClay-inspired signature luminous V-shaped scroll curtain transitioning
 * smoothly from the dark Deep Plum showcase into the Light Lavender canvas.
 */
export function QClayLightCurtain() {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });

  const y = useTransform(scrollYProgress, [0, 0.65], [70, 0]);
  const scaleY = useTransform(scrollYProgress, [0, 0.65], [0.55, 1.05]);
  const glowOpacity = useTransform(
    scrollYProgress,
    [0, 0.38, 0.82],
    [0.35, 1, 0.85],
  );

  return (
    <div ref={ref} className="qclayCurtainStage" aria-hidden="true">
      <motion.div
        className="qclayCurtainGlow"
        style={reduce ? undefined : { opacity: glowOpacity, y }}
      />
      <motion.svg
        className="qclayCurtainSvg"
        viewBox="0 0 1440 240"
        preserveAspectRatio="none"
        style={
          reduce
            ? undefined
            : { scaleY, originY: 1, originX: 0.5, transformOrigin: "50% 100%" }
        }
      >
        <defs>
          <linearGradient id="qclayRimGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#d18279" stopOpacity="0.92" />
            <stop offset="50%" stopColor="#e7b170" stopOpacity="1" />
            <stop offset="100%" stopColor="#d18279" stopOpacity="0.92" />
          </linearGradient>
          <filter id="qclayRimBlur" x="-10%" y="-40%" width="120%" height="180%">
            <feGaussianBlur stdDeviation="14" />
          </filter>
        </defs>
        {/* Warm Gold / Coral Luminous Rim Glow */}
        <path
          d="M0,18 Q360,210 720,210 Q1080,210 1440,18 L1440,240 L0,240 Z"
          fill="none"
          stroke="url(#qclayRimGrad)"
          strokeWidth="26"
          filter="url(#qclayRimBlur)"
          opacity="0.85"
        />
        {/* Crisp Light Lavender Curtain Fill Rising Into Next Section */}
        <path
          d="M0,34 Q360,216 720,216 Q1080,216 1440,34 L1440,240 L0,240 Z"
          fill="#f4f1fa"
        />
      </motion.svg>
    </div>
  );
}
