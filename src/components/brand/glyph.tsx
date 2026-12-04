import { useId } from "react";

/** The LENS mark: a whole bean with a lens-circle cut from its shoulder (concept A, "Focus"). */
export function Glyph({
  className,
  title,
}: {
  className?: string;
  /** Provide for a standalone logo; omit when decorative next to the wordmark. */
  title?: string;
}) {
  const maskId = useId();
  return (
    <svg
      viewBox="0 0 40 44"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <mask id={maskId}>
          <rect width="40" height="44" fill="#fff" />
          <circle cx="31" cy="9" r="8" fill="#000" />
          <path d="M20 8c-5 6-5 12 0 18s5 11 0 16" fill="none" stroke="#000" strokeWidth="2.6" />
        </mask>
      </defs>
      <ellipse cx="20" cy="24" rx="15" ry="19" fill="currentColor" mask={`url(#${maskId})`} />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return <span className={`font-semibold tracking-[0.3em] ${className ?? ""}`}>LENS</span>;
}
