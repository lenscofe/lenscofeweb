import { Glyph } from "@/components/brand/glyph";

/**
 * Shown while the 3D is getting ready: the LENS bean, breathing softly, in the page's ink.
 * Never a picture of a bag (that was the old design, and it flashed before the 3D arrived).
 */
export function StoryLoader({ ready, className = "" }: { ready: boolean; className?: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 grid place-items-center transition-opacity duration-500 ${ready ? "opacity-0" : "opacity-100"} ${className}`}
    >
      <div className="flex flex-col items-center gap-4">
        <Glyph className="story-breathe h-14 w-10 text-(--ink)" />
        <span className="story-loading-line block h-px w-24 overflow-hidden bg-current/15 text-(--ink)" />
      </div>
    </div>
  );
}
