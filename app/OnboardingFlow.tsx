"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Gavel,
  History,
  Home as HomeIcon,
  Mic,
  Sparkles,
  Trophy,
  Upload,
  UserRound,
  Users,
  X,
} from "lucide-react";
import type { Club } from "./Club";
import { Avatar } from "./Community";
import { formats } from "./debate";
import { validateGmail } from "./emailValidation";
import { api } from "./media";
import { request } from "./sessionClient";
import { playClick, playDismiss, playSuccess } from "./sounds";

interface TourStep {
  id: string;
  selector: string;
  fallbackSelector?: string;
  title: string;
  eyebrow: string;
  description: string;
  href: string;
  icon:
    | "home"
    | "room"
    | "motions"
    | "tournaments"
    | "sessions"
    | "debaters"
    | "history"
    | "profile";
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "home",
    selector: '[data-tour="nav-home"]',
    title: "Home",
    eyebrow: "Club overview",
    description:
      "Your front door to IUBDC — explore national & international milestones, event photography, archival disciplines, and quick FAQs.",
    href: "/",
    icon: "home",
  },
  {
    id: "setup",
    selector: '[data-tour="nav-setup"]',
    fallbackSelector: '[data-tour="nav-room-cta"]',
    title: "Debate Room",
    eyebrow: "Host a live chamber",
    description:
      "Launch a live AP, BP, or Quick Duel round with real-time audio/video, isolated team prep rooms, POIs, and human Judge controls.",
    href: "/setup",
    icon: "room",
  },
  {
    id: "motions",
    selector: '[data-tour="nav-motions"]',
    title: "Motion Library",
    eyebrow: "46,000+ tournament motions",
    description:
      "Browse motions by theme, save favourites, and build grounded Government & Opposition research briefs backed by historical sources.",
    href: "/motions",
    icon: "motions",
  },
  {
    id: "tournaments",
    selector: '[data-tour="nav-tournaments"]',
    title: "Tournaments",
    eyebrow: "Club competitions",
    description:
      "View upcoming IUBDC tournaments, register your team, and track live fixtures and official draws.",
    href: "/tournaments",
    icon: "tournaments",
  },
  {
    id: "sessions",
    selector: '[data-tour="nav-sessions"]',
    title: "Sessions",
    eyebrow: "Join live rooms",
    description:
      "See active debate chambers open right now — claim open speaker seats, step in as Judge, or spectate from the audience.",
    href: "/sessions",
    icon: "sessions",
  },
  {
    id: "debaters",
    selector: '[data-tour="nav-debaters"]',
    title: "Debaters",
    eyebrow: "Sparring community",
    description:
      "Discover fellow IUBDC speakers, check their weekly free debate times, and follow partners to get availability alerts.",
    href: "/debaters",
    icon: "debaters",
  },
  {
    id: "history",
    selector: '[data-tour="nav-history"]',
    title: "History",
    eyebrow: "Track record & ballots",
    description:
      "Review completed debates, official Judge rubric scorecards, feedback remarks, and free recordings saved on your device.",
    href: "/history",
    icon: "history",
  },
  {
    id: "profile",
    selector: '[data-tour="nav-profile"]',
    fallbackSelector: '[data-tour="nav-bell"]',
    title: "Alerts & Profile",
    eyebrow: "Your debater hub",
    description:
      "Check real-time follow & club announcements on the bell, set your free practice slots, track wins/losses, or replay this tour anytime.",
    href: "/profile",
    icon: "profile",
  },
];

function StepIcon({ kind }: { kind: TourStep["icon"] }) {
  switch (kind) {
    case "home":
      return <HomeIcon size={16} />;
    case "room":
      return <Mic size={16} />;
    case "motions":
      return <BookOpen size={16} />;
    case "tournaments":
      return <Trophy size={16} />;
    case "sessions":
      return <Gavel size={16} />;
    case "debaters":
      return <Users size={16} />;
    case "history":
      return <History size={16} />;
    case "profile":
      return <UserRound size={16} />;
  }
}

async function fitAvatarFile(file: File): Promise<Blob> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw Error("Choose a JPEG, PNG or WebP image.");
  }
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

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export default function OnboardingFlow({
  view,
  club,
  setClub,
  onProfileSaved,
}: {
  view: string;
  club?: Club;
  setClub: (c: Club) => void;
  onProfileSaved?: (displayName: string) => void;
}) {
  const me = club?.me;
  const uid = me?.uid || "";

  // Profile setup state
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [clubName, setClubName] = useState("");
  const [preferred, setPreferred] = useState(1);
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [profileErr, setProfileErr] = useState("");
  const initializedUidRef = useRef("");

  // Tour state
  const [promptDismissed, setPromptDismissed] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [vw, setVw] = useState(1280);

  // Sync form defaults once per logged-in user
  useEffect(() => {
    if (!me || initializedUidRef.current === me.uid) return;
    initializedUidRef.current = me.uid;
    setDisplayName(me.display || "");
    setEmail(me.email || "");
    setClubName(me.club || "");
    setPreferred(
      me.preferred === 0 || me.preferred === 1 || me.preferred === 2
        ? me.preferred
        : 1,
    );
    setBio(me.bio || "");
  }, [me]);

  // Listen for manual replay trigger (e.g., "Site tour" button on My Profile)
  useEffect(() => {
    const onReplay = () => {
      if (!me) return;
      playClick();
      setPromptDismissed(false);
      setStepIdx(0);
      setTourActive(true);
    };
    window.addEventListener("iubdc:start-tour", onReplay);
    return () => window.removeEventListener("iubdc:start-tour", onReplay);
  }, [me]);

  const inRoom = view === "room";
  const needsProfile = Boolean(me && !inRoom && !me.profile_completed);
  const showTourPrompt = Boolean(
    me &&
      !inRoom &&
      me.profile_completed &&
      !me.tour_completed &&
      !tourActive &&
      !promptDismissed,
  );

  // Lock body scroll while the mandatory Profile Setup modal is open
  useEffect(() => {
    if (!needsProfile) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [needsProfile]);

  const finishTour = useCallback(
    async (playSound = true) => {
      setTourActive(false);
      setPromptDismissed(true);
      if (playSound) playSuccess();
      if (!club?.me) return;
      if (!club.me.tour_completed) {
        setClub({
          ...club,
          me: { ...club.me, tour_completed: true },
        });
        try {
          await api("club", { action: "completeTour" });
        } catch {}
      }
    },
    [club, setClub],
  );

  const activeStep = TOUR_STEPS[stepIdx] || TOUR_STEPS[0];

  const resolveStepElement = useCallback((step: TourStep): HTMLElement | null => {
    const primary = document.querySelector<HTMLElement>(step.selector);
    if (primary) {
      const r = primary.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return primary;
    }
    if (step.fallbackSelector) {
      const fb = document.querySelector<HTMLElement>(step.fallbackSelector);
      if (fb) {
        const r = fb.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return fb;
      }
    }
    const menuBtn = document.querySelector<HTMLElement>("header.mast .menuBtn");
    if (menuBtn) {
      const r = menuBtn.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return menuBtn;
    }
    return null;
  }, []);

  // Measure target rect & highlight active nav item during the interactive tour
  useEffect(() => {
    if (!tourActive) {
      document.body.classList.remove("iubdcTourMode");
      document
        .querySelectorAll(".tourTargetGlow")
        .forEach((el) => el.classList.remove("tourTargetGlow"));
      setRect(null);
      return;
    }

    document.body.classList.add("iubdcTourMode");

    const updateMeasure = () => {
      setVw(window.innerWidth);
      document
        .querySelectorAll(".tourTargetGlow")
        .forEach((el) => el.classList.remove("tourTargetGlow"));
      const el = resolveStepElement(activeStep);
      if (!el) {
        setRect(null);
        return;
      }
      el.classList.add("tourTargetGlow");
      const r = el.getBoundingClientRect();
      setRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
      });
    };

    updateMeasure();
    window.addEventListener("resize", updateMeasure);
    window.addEventListener("scroll", updateMeasure, true);
    return () => {
      window.removeEventListener("resize", updateMeasure);
      window.removeEventListener("scroll", updateMeasure, true);
      document.body.classList.remove("iubdcTourMode");
      document
        .querySelectorAll(".tourTargetGlow")
        .forEach((el) => el.classList.remove("tourTargetGlow"));
    };
  }, [tourActive, activeStep, resolveStepElement]);

  // Interactive hover exploration: hovering any navbar section during the tour switches the spotlight & details live
  useEffect(() => {
    if (!tourActive) return;

    const matchStepForNode = (node: HTMLElement): number => {
      const tourKey = node.getAttribute("data-tour");
      if (!tourKey) return -1;
      if (tourKey === "nav-room-cta") {
        return TOUR_STEPS.findIndex((s) => s.id === "setup");
      }
      if (tourKey === "nav-bell") {
        return TOUR_STEPS.findIndex((s) => s.id === "profile");
      }
      return TOUR_STEPS.findIndex(
        (s) => s.selector === `[data-tour="${tourKey}"]`,
      );
    };

    const onPointerOver = (e: Event) => {
      const target = e.target as HTMLElement | null;
      const navEl = target?.closest<HTMLElement>("header.mast [data-tour]");
      if (!navEl) return;
      const idx = matchStepForNode(navEl);
      if (idx >= 0) {
        setStepIdx((prev) => (prev === idx ? prev : idx));
      }
    };

    const onNavClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const navEl = target?.closest<HTMLElement>("header.mast [data-tour]");
      if (!navEl) return;
      const idx = matchStepForNode(navEl);
      if (idx >= 0) {
        e.preventDefault();
        e.stopPropagation();
        playClick();
        setStepIdx(idx);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void finishTour(false);
      } else if (e.key === "ArrowRight") {
        setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };

    document.addEventListener("pointerover", onPointerOver, true);
    document.addEventListener("click", onNavClick, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerover", onPointerOver, true);
      document.removeEventListener("click", onNavClick, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [tourActive, finishTour]);

  // Compute safe floating tooltip card coordinates below the highlighted nav target
  const cardLayout = useMemo(() => {
    const cardW = Math.min(368, Math.max(280, vw - 28));
    if (!rect) {
      return {
        top: 84,
        left: Math.max(14, (vw - cardW) / 2),
        width: cardW,
        arrowLeft: cardW / 2,
        showArrow: false,
      };
    }
    const targetCenter = rect.left + rect.width / 2;
    const idealLeft = targetCenter - cardW / 2;
    const clampedLeft = Math.max(14, Math.min(vw - cardW - 14, idealLeft));
    const arrowLeft = Math.max(
      24,
      Math.min(cardW - 24, targetCenter - clampedLeft),
    );
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    return {
      top: Math.min(vh - 260, rect.top + rect.height + 16),
      left: clampedLeft,
      width: cardW,
      arrowLeft,
      showArrow: true,
    };
  }, [rect, vw]);

  if (!me || inRoom) return null;

  const firstName = (me.display || me.handle || "Debater").split(/\s+/)[0];

  // STAGE 1 — PRIORITY PROFILE SETUP MODAL
  if (needsProfile) {
    return (
      <div
        className="onboardBackdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboard-profile-title"
      >
        <div className="onboardModal">
          <div className="onboardModalHead">
            <span className="onboardStepBadge">
              <Sparkles size={13} />
              Step 1 of 2 · Complete your profile
            </span>
            <h2 id="onboard-profile-title">Welcome to IUBDC, {firstName}</h2>
            <p>
              Set up your debater profile first so teammates and judges can
              recognize you in live chambers. A quick site tour follows right
              after.
            </p>
          </div>

          <form
            className="onboardForm"
            onSubmit={async (e) => {
              e.preventDefault();
              setProfileErr("");
              const cleanName = displayName.trim();
              const cleanEmail = email.trim();
              const cleanClub = clubName.trim();
              const cleanBio = bio.trim();

              if (cleanName.length < 2) {
                setProfileErr("Enter your display name (at least 2 characters).");
                return;
              }
              if (!cleanEmail) {
                setProfileErr("Enter your Gmail or .edu email address.");
                return;
              }
              const currentEmail = String(me.email || "").trim().toLowerCase();
              let normalizedEmail = cleanEmail.toLowerCase();
              if (normalizedEmail !== currentEmail) {
                const checkEmail = validateGmail(cleanEmail);
                if (!checkEmail.ok) {
                  setProfileErr(checkEmail.error);
                  return;
                }
                normalizedEmail = checkEmail.email;
              }
              if (cleanClub.length < 2) {
                setProfileErr(
                  "Enter your club, university, or department (e.g. IUBDC — IUB).",
                );
                return;
              }
              if (cleanBio.length < 8) {
                setProfileErr(
                  "Add a short bio (at least 8 characters) about your debate style or interests.",
                );
                return;
              }

              setSaving(true);
              try {
                const updated = await api("club", {
                  action: "profile",
                  name: cleanName,
                  email: normalizedEmail,
                  club: cleanClub,
                  bio: cleanBio,
                  format: preferred,
                  directory: view === "profile",
                  community: view === "profile" || view === "debaters",
                  tournaments: view === "tournaments" || view === "profile",
                });
                playSuccess();
                setClub(updated);
                if (updated?.me?.display) {
                  localStorage.setItem("alias", updated.me.display);
                  onProfileSaved?.(updated.me.display);
                }
              } catch (err) {
                setProfileErr(
                  err instanceof Error
                    ? err.message
                    : "Could not save your profile. Please try again.",
                );
              } finally {
                setSaving(false);
              }
            }}
          >
            {/* Optional Profile Picture */}
            <div className="onboardAvatarRow">
              <span className="monogram onboardAvatarPreview">
                <Avatar person={me} name={displayName || me.display} />
              </span>
              <div className="onboardAvatarMeta">
                <strong>Profile photo (optional)</strong>
                <small>
                  Shown on your profile and when you speak with camera off.
                </small>
                <label className="onboardUploadBtn">
                  <Upload size={14} />
                  <span>
                    {uploading
                      ? "Uploading…"
                      : me.has_avatar
                        ? "Change photo"
                        : "Upload photo"}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploading || saving}
                    onChange={async (e) => {
                      const input = e.currentTarget;
                      const file = input.files?.[0];
                      if (!file) return;
                      setUploading(true);
                      setProfileErr("");
                      try {
                        await request("avatar", await fitAvatarFile(file));
                        playSuccess();
                        const refreshed = await api("club", {
                          action: "read",
                          directory: view === "profile",
                          community: view === "profile" || view === "debaters",
                          tournaments:
                            view === "tournaments" || view === "profile",
                        });
                        setClub(refreshed);
                      } catch (err) {
                        setProfileErr(
                          err instanceof Error
                            ? err.message
                            : "Could not upload picture.",
                        );
                      } finally {
                        input.value = "";
                        setUploading(false);
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="onboardGrid">
              <label>
                <span>Display name *</span>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={40}
                  required
                  placeholder="Your full name"
                />
              </label>

              <label>
                <span>Gmail or .edu email *</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  maxLength={120}
                  required
                  placeholder="name@gmail.com or id@iub.edu.bd"
                />
              </label>

              <label>
                <span>Club or university *</span>
                <input
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  maxLength={80}
                  required
                  placeholder="e.g. IUBDC — Independent University, Bangladesh"
                />
              </label>

              <label>
                <span>Preferred debate format *</span>
                <select
                  value={preferred}
                  onChange={(e) => setPreferred(Number(e.target.value))}
                >
                  {formats.map((f, idx) => (
                    <option key={f} value={idx}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>

              <label className="onboardFull">
                <span>Short debater bio *</span>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={240}
                  rows={3}
                  required
                  placeholder="Share your speaking role, batch or major, and topics you enjoy debating…"
                />
              </label>
            </div>

            {profileErr && (
              <p className="onboardError" role="alert">
                {profileErr}
              </p>
            )}

            <div className="onboardFooter">
              <small>
                You can update your bio &amp; weekly free hours anytime in My
                Profile.
              </small>
              <button
                type="submit"
                className="onboardPrimaryBtn"
                disabled={saving || uploading}
              >
                {saving ? "Saving profile…" : "Save profile & continue"}
                <ArrowRight size={15} />
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // STAGE 2A — SMALL WELCOME TOUR POP-UP (AFTER PROFILE SETUP)
  if (showTourPrompt) {
    return (
      <aside
        className="tourPromptCard"
        role="dialog"
        aria-label="Quick website tour invitation"
      >
        <div className="tourPromptTop">
          <span className="tourPromptPill">
            <Compass size={13} />
            Quick website tour
          </span>
          <button
            type="button"
            className="tourPromptClose"
            aria-label="Dismiss tour prompt"
            onClick={() => {
              playDismiss();
              void finishTour(false);
            }}
          >
            <X size={15} />
          </button>
        </div>
        <h3>Ready for a quick tour, {firstName}?</h3>
        <p>
          Profile is all set. Hover or step through each navigation section to
          see how debate rooms, motions, sessions, and profiles work.
        </p>
        <div className="tourPromptActions">
          <button
            type="button"
            className="onboardPrimaryBtn"
            onClick={() => {
              playClick();
              setStepIdx(0);
              setTourActive(true);
            }}
          >
            Start quick tour
            <ArrowRight size={14} />
          </button>
          <button
            type="button"
            className="tourSecondaryBtn"
            onClick={() => {
              playDismiss();
              void finishTour(false);
            }}
          >
            Maybe later
          </button>
        </div>
      </aside>
    );
  }

  // STAGE 2B — INTERACTIVE NAVIGATION HOVER & SPOTLIGHT TOUR
  if (!tourActive) return null;

  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  return (
    <div
      className="tourOverlayRoot"
      role="dialog"
      aria-modal="false"
      aria-label={`Website tour step ${stepIdx + 1} of ${TOUR_STEPS.length}`}
    >
      {/* Translucent dim backdrop below the elevated top navbar */}
      <div
        className="tourBackdropScrim"
        onClick={() => void finishTour(false)}
        aria-hidden="true"
      />

      {/* Glowing Warm Gold ring around the currently highlighted nav element */}
      {rect && (
        <div
          className="tourSpotlightRing"
          style={{
            top: Math.max(4, rect.top - 5),
            left: Math.max(4, rect.left - 7),
            width: rect.width + 14,
            height: rect.height + 10,
          }}
          aria-hidden="true"
        />
      )}

      {/* Compact Section Detail Card anchored directly underneath the highlighted nav item */}
      <div
        className="tourPopoverCard"
        style={{
          top: cardLayout.top,
          left: cardLayout.left,
          width: cardLayout.width,
        }}
      >
        {cardLayout.showArrow && (
          <span
            className="tourPopoverArrow"
            style={{ left: cardLayout.arrowLeft }}
            aria-hidden="true"
          />
        )}

        <div className="tourPopoverHead">
          <span className="tourStepIcon">
            <StepIcon kind={activeStep.icon} />
          </span>
          <div className="tourPopoverTitles">
            <small>{activeStep.eyebrow}</small>
            <h4>{activeStep.title}</h4>
          </div>
          <span className="tourStepCounter">
            {stepIdx + 1} / {TOUR_STEPS.length}
          </span>
          <button
            type="button"
            className="tourPopoverClose"
            aria-label="Close tour"
            onClick={() => {
              playDismiss();
              void finishTour(false);
            }}
          >
            <X size={15} />
          </button>
        </div>

        <p className="tourPopoverDesc">{activeStep.description}</p>

        {vw >= 960 && (
          <div className="tourHoverHint">
            <Bell size={12} />
            <span>Tip: hover any top navigation item to preview it live</span>
          </div>
        )}

        <div className="tourStepDots" aria-hidden="true">
          {TOUR_STEPS.map((st, idx) => (
            <button
              key={st.id}
              type="button"
              className={`tourDotBtn ${idx === stepIdx ? "isActive" : ""}`}
              aria-label={`Jump to ${st.title}`}
              onClick={() => {
                playClick();
                setStepIdx(idx);
              }}
            />
          ))}
        </div>

        <div className="tourPopoverFoot">
          <Link
            href={activeStep.href}
            className="tourVisitLink"
            onClick={() => void finishTour(false)}
          >
            Open {activeStep.title}
          </Link>

          <div className="tourNavBtns">
            {!isFirst && (
              <button
                type="button"
                className="tourSecondaryBtn compact"
                onClick={() => {
                  playClick();
                  setStepIdx((i) => Math.max(0, i - 1));
                }}
              >
                <ChevronLeft size={14} />
                Back
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                className="onboardPrimaryBtn compact"
                onClick={() => void finishTour(true)}
              >
                <Check size={14} />
                Finish
              </button>
            ) : (
              <button
                type="button"
                className="onboardPrimaryBtn compact"
                onClick={() => {
                  playClick();
                  setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
                }}
              >
                Next
                <ChevronRight size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
