"use client";

import { useId, type CSSProperties } from "react";
import { Wordmark } from "@/components/brand/glyph";

/**
 * The LENS bean filling with coffee as the 3D gets ready: its gold outline draws itself, then
 * coffee rises inside it (with a moving surface and a line of crema) as far as the work has
 * got. The bean is the logo's own (its crease is the S of LENS).
 */
function FillingBean({ progress, className = "" }: { progress: number; className?: string }) {
  // Only letters and digits: React's ids contain characters a url(#…) reference can't use.
  const id = `b${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  // The coffee's surface, from the bean's bottom (y 42) to its top (y 2).
  const level = 42 - 40 * Math.min(1, Math.max(0, progress));
  return (
    <svg viewBox="0 0 32 44" className={className} aria-hidden>
      <defs>
        <clipPath id={`bean-${id}`}>
          <ellipse cx="16" cy="22" rx="14" ry="20" />
        </clipPath>
        <mask id={`crease-${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="44">
          <rect width="32" height="44" fill="#fff" />
          <path
            d="M21 5C12 5 11 15 16 22C21 29 20 39 11 39"
            fill="none"
            stroke="#000"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </mask>
        <linearGradient id={`coffee-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a5a32" />
          <stop offset="0.35" stopColor="#5a3420" />
          <stop offset="1" stopColor="#2a160c" />
        </linearGradient>
      </defs>
      {/* The empty bean, faint. */}
      <ellipse
        cx="16"
        cy="22"
        rx="14"
        ry="20"
        fill="currentColor"
        opacity="0.08"
        mask={`url(#crease-${id})`}
      />
      {/* The coffee, rising. */}
      <g clipPath={`url(#bean-${id})`} mask={`url(#crease-${id})`}>
        <g className="story-fill" style={{ transform: `translateY(${level}px)` } as CSSProperties}>
          <g className="story-wave">
            <path
              d="M-32 0 Q-28 -1.6 -24 0 T-16 0 T-8 0 T0 0 T8 0 T16 0 T24 0 T32 0 T40 0 T48 0 T56 0 V60 H-32 Z"
              fill={`url(#coffee-${id})`}
            />
            <path
              d="M-32 0 Q-28 -1.6 -24 0 T-16 0 T-8 0 T0 0 T8 0 T16 0 T24 0 T32 0 T40 0 T48 0 T56 0"
              fill="none"
              stroke="#d9b98a"
              strokeWidth="0.9"
              opacity="0.85"
            />
          </g>
        </g>
      </g>
      {/* The gold outline and crease, drawing themselves in. */}
      <ellipse
        cx="16"
        cy="22"
        rx="14"
        ry="20"
        fill="none"
        stroke="#c8a96a"
        strokeWidth="0.8"
        pathLength={100}
        className="story-outline"
      />
      <path
        d="M21 5C12 5 11 15 16 22C21 29 20 39 11 39"
        fill="none"
        stroke="#c8a96a"
        strokeWidth="0.8"
        strokeLinecap="round"
        pathLength={100}
        className="story-outline story-outline-late"
      />
    </svg>
  );
}

/**
 * Inside a 3D area (a coffee's page, /beans, or the story after the first visit): the filling
 * bean, small, until the 3D is ready. Never a picture of a bag.
 */
export function StoryLoader({
  ready,
  progress = 0,
  className = "",
}: {
  ready: boolean;
  progress?: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 grid place-items-center transition-opacity duration-500 ${ready ? "opacity-0" : "opacity-100"} ${className}`}
    >
      <FillingBean progress={progress} className="h-16 w-12 text-(--ink)" />
    </div>
  );
}

/**
 * The first visit's loading screen: a warm room, the bean filling with coffee as the story's 3D
 * downloads and builds, the wordmark and how far it has got. When it is ready it closes into
 * the bean like an iris, onto the story already playing.
 */
export function LoadingScreen({ progress, leaving }: { progress: number; leaving: boolean }) {
  const pct = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  return (
    <div
      data-leaving={leaving}
      className="story-screen fixed inset-0 z-[100] grid place-items-center bg-[radial-gradient(120%_90%_at_50%_40%,#5a321c_0%,#2a170d_45%,#120905_100%)] text-[#f5efe8] motion-reduce:hidden"
    >
      {/* Said once, not at every percent. */}
      <p role="status" className="sr-only">
        {leaving ? "Ready." : "Loading the coffee story."}
      </p>
      <div aria-hidden className="story-grain pointer-events-none absolute inset-0" />
      <div aria-hidden className="story-screen-inner flex flex-col items-center">
        <FillingBean
          progress={progress}
          className="h-[min(30svh,220px)] w-[min(22svh,160px)] text-[#f5efe8]"
        />
        <Wordmark className="mt-10 text-[22px] text-[#c8a96a]" />
        <p className="mt-5 text-[14px] text-[#c9b8a6] tabular-nums">
          Roasting your coffee… <span className="text-[#f5efe8]">{pct}%</span>
        </p>
      </div>
    </div>
  );
}
