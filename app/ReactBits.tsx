"use client";

import Link, { type LinkProps } from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";

type SpotlightTheme = "light" | "dark";

function updateSpotlightCoords(
  el: HTMLElement | null,
  e: MouseEvent<HTMLElement>,
) {
  if (!el) return;
  const rect = el.getBoundingClientRect();
  el.style.setProperty("--rb-x", `${e.clientX - rect.left}px`);
  el.style.setProperty("--rb-y", `${e.clientY - rect.top}px`);
}

interface SpotlightCardProps extends HTMLAttributes<HTMLElement> {
  as?: "div" | "article" | "section";
  theme?: SpotlightTheme;
  spotlightColor?: string;
  children: ReactNode;
}

/**
 * Adapted from React Bits SpotlightCard (zero external dependencies).
 * Adds a restrained pointer-tracking surface sheen gated to fine-pointer hover
 * devices and automatically disabled under prefers-reduced-motion.
 */
export function SpotlightCard({
  as = "div",
  theme = "light",
  spotlightColor,
  className = "",
  style,
  onMouseMove,
  children,
  ...rest
}: SpotlightCardProps) {
  const ref = useRef<HTMLElement | null>(null);
  const Tag = as;

  const mergedStyle = spotlightColor
    ? ({ ...style, "--rb-spot": spotlightColor } as CSSProperties)
    : style;

  const handleMouseMove = (e: MouseEvent<HTMLElement>) => {
    updateSpotlightCoords(ref.current, e);
    onMouseMove?.(e);
  };

  return (
    <Tag
      ref={ref as never}
      onMouseMove={handleMouseMove}
      className={`rbSpotlight ${theme === "dark" ? "rbSpotlightDark" : "rbSpotlightLight"} ${className}`.trim()}
      style={mergedStyle}
      {...rest}
    >
      {children}
    </Tag>
  );
}

interface SpotlightLinkProps extends LinkProps {
  theme?: SpotlightTheme;
  spotlightColor?: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  "data-reveal"?: string;
  "data-delay"?: string;
}

export function SpotlightLink({
  theme = "light",
  spotlightColor,
  className = "",
  style,
  children,
  ...rest
}: SpotlightLinkProps) {
  const ref = useRef<HTMLAnchorElement | null>(null);
  const mergedStyle = spotlightColor
    ? ({ ...style, "--rb-spot": spotlightColor } as CSSProperties)
    : style;

  return (
    <Link
      ref={ref}
      onMouseMove={(e) => updateSpotlightCoords(ref.current, e)}
      className={`rbSpotlight ${theme === "dark" ? "rbSpotlightDark" : "rbSpotlightLight"} ${className}`.trim()}
      style={mergedStyle}
      {...rest}
    >
      {children}
    </Link>
  );
}

interface CountUpProps {
  to: number;
  from?: number;
  duration?: number;
  separator?: string;
  className?: string;
}

function formatNumber(n: number, separator: string) {
  const rounded = Math.round(n);
  if (!separator) return String(rounded);
  return rounded.toLocaleString("en-US").replace(/,/g, separator);
}

/**
 * Adapted from React Bits CountUp (zero external dependencies).
 * Uses IntersectionObserver + requestAnimationFrame expo ease-out, tabular-nums,
 * and instant final value rendering on SSR and under prefers-reduced-motion.
 */
export function CountUp({
  to,
  from = 0,
  duration = 1.1,
  separator = ",",
  className = "",
}: CountUpProps) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const [value, setValue] = useState<number>(to);
  const startedRef = useRef(false);

  useEffect(() => {
    const el = spanRef.current;
    if (!el || startedRef.current) return;

    if (
      typeof window === "undefined" ||
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      startedRef.current = true;
      setValue(to);
      return;
    }

    let rafId = 0;

    const runAnimation = () => {
      if (startedRef.current) return;
      startedRef.current = true;
      const startFrom = from || Math.round(to * 0.72);
      const ms = Math.max(300, duration * 1000);
      const startTime = performance.now();

      const tick = (now: number) => {
        const progress = Math.min(1, (now - startTime) / ms);
        // Smooth exponential ease-out matching cubic-bezier(0.22, 1, 0.36, 1)
        const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
        setValue(startFrom + (to - startFrom) * eased);
        if (progress < 1) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          setValue(to);
        }
      };

      rafId = window.requestAnimationFrame(tick);
    };

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          io.disconnect();
          runAnimation();
        }
      },
      { threshold: 0.2 },
    );

    io.observe(el);

    return () => {
      io.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [to, from, duration]);

  return (
    <span ref={spanRef} className={`rbCountUp ${className}`.trim()}>
      {formatNumber(value, separator)}
    </span>
  );
}
