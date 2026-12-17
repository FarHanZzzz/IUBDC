"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Volume2, VolumeX } from "lucide-react";

const VIDEO_ID = "PxdVJNh0eyI";
const STORAGE_KEY = "iubdc.bgm.muted";
const DEFAULT_VOLUME = 35;

type YTPlayer = {
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  setVolume: (v: number) => void;
  destroy: () => void;
};

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement,
        opts: {
          width?: number | string;
          height?: number | string;
          videoId: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayer }) => void;
            onStateChange?: (e: { data: number; target: YTPlayer }) => void;
          };
        },
      ) => YTPlayer;
      PlayerState?: { PLAYING: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export default function AmbientMusic() {
  const pathname = usePathname();
  const inRoom = pathname === "/room";
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const readyRef = useRef(false);
  const mutedRef = useRef(false);
  const inRoomRef = useRef(inRoom);
  const bootRef = useRef<(() => void) | null>(null);

  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);

  inRoomRef.current = inRoom;

  useEffect(() => {
    let savedMuted = false;
    try {
      savedMuted = localStorage.getItem(STORAGE_KEY) === "1";
    } catch {}
    mutedRef.current = savedMuted;
    setMuted(savedMuted);

    let alive = true;
    let startedLoad = false;
    let idleTimer: number | undefined;

    const tryPlay = () => {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      p.setVolume(DEFAULT_VOLUME);
      if (mutedRef.current || inRoomRef.current) {
        p.mute();
        p.pauseVideo();
        return;
      }
      p.unMute();
      p.playVideo();
    };

    const mountPlayer = () => {
      if (!alive || !hostRef.current || playerRef.current || !window.YT?.Player)
        return;
      playerRef.current = new window.YT.Player(hostRef.current, {
        width: 200,
        height: 200,
        videoId: VIDEO_ID,
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          loop: 1,
          modestbranding: 1,
          playsinline: 1,
          playlist: VIDEO_ID,
          rel: 0,
        },
        events: {
          onReady: (e) => {
            readyRef.current = true;
            e.target.setVolume(DEFAULT_VOLUME);
            tryPlay();
          },
          onStateChange: (e) => {
            setPlaying(e.data === 1 && !mutedRef.current && !inRoomRef.current);
          },
        },
      });
    };

    const loadYoutube = () => {
      if (!alive || startedLoad) return;
      startedLoad = true;
      if (window.YT?.Player) {
        mountPlayer();
        return;
      }
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        mountPlayer();
      };
      if (
        !document.querySelector('script[src="https://www.youtube.com/iframe_api"]')
      ) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        document.head.appendChild(script);
      }
    };
    bootRef.current = loadYoutube;

    const onGesture = (ev: Event) => {
      if (
        ev.target instanceof Element &&
        ev.target.closest(".bgmToggle")
      )
        return;
      if (!mutedRef.current && !inRoomRef.current) {
        loadYoutube();
        tryPlay();
      }
    };

    window.addEventListener("pointerdown", onGesture, { passive: true });
    window.addEventListener("keydown", onGesture, { passive: true });

    if (!savedMuted && !inRoomRef.current) {
      idleTimer = window.setTimeout(loadYoutube, 900);
    }

    return () => {
      alive = false;
      bootRef.current = null;
      if (idleTimer) clearTimeout(idleTimer);
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
      try {
        playerRef.current?.destroy();
      } catch {}
      playerRef.current = null;
      readyRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!inRoom && !muted) bootRef.current?.();
    const p = playerRef.current;
    if (!p || !readyRef.current) return;
    if (inRoom || muted) {
      p.pauseVideo();
      setPlaying(false);
    } else {
      p.setVolume(DEFAULT_VOLUME);
      p.unMute();
      p.playVideo();
    }
  }, [inRoom, muted]);

  const toggle = () => {
    const nextMuted = !muted;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    try {
      localStorage.setItem(STORAGE_KEY, nextMuted ? "1" : "0");
    } catch {}
    if (!nextMuted && !inRoomRef.current) {
      bootRef.current?.();
    }
    const p = playerRef.current;
    if (!p || !readyRef.current) return;
    if (nextMuted) {
      p.mute();
      p.pauseVideo();
      setPlaying(false);
    } else if (!inRoomRef.current) {
      p.setVolume(DEFAULT_VOLUME);
      p.unMute();
      p.playVideo();
    }
  };

  const label = muted
    ? "Muted"
    : inRoom
      ? "Paused in room"
      : playing
        ? "Music on"
        : "Play music";

  return (
    <>
      <div className="bgmHost" aria-hidden="true">
        <div ref={hostRef} />
      </div>
      <button
        type="button"
        className={"bgmToggle" + (muted ? " isMuted" : "")}
        aria-label={
          muted
            ? "Unmute orchestral background music"
            : "Mute orchestral background music"
        }
        aria-pressed={!muted}
        title={
          muted
            ? "Unmute background orchestral music"
            : "Mute background orchestral music"
        }
        onClick={toggle}
      >
        {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        <span>{label}</span>
      </button>
    </>
  );
}
