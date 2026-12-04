import { useId } from "react";

/** The LENS bean. Its centre crease is drawn as the S of LENS, so it doubles as the last letter of the logo. */
export function Glyph({
  className,
  title,
}: {
  className?: string;
  /** Provide for a standalone logo; omit when decorative. */
  title?: string;
}) {
  const maskId = useId();
  return (
    <svg
      viewBox="2 2 28 40"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <mask id={maskId}>
          <rect width="32" height="44" fill="#fff" />
          <path
            d="M21 5C12 5 11 15 16 22C21 29 20 39 11 39"
            fill="none"
            stroke="#000"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </mask>
      </defs>
      <ellipse cx="16" cy="22" rx="14" ry="20" fill="currentColor" mask={`url(#${maskId})`} />
    </svg>
  );
}

/**
 * The full logo: "LEN" with the bean as its S. Sized by font-size, so set a text size class.
 * Decorative unless `title` is given (e.g. when it is the only content of a link, label the link).
 */
export function Wordmark({ className, title }: { className?: string; title?: string }) {
  return (
    <span
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={`inline-flex items-center leading-none font-semibold tracking-[0.3em] ${className ?? ""}`}
    >
      LEN
      <Glyph className="h-[1em] w-[0.7em]" />
    </span>
  );
}
