import type { CSSProperties } from "react";
import type { LiveSection, SectionContentMap } from "@/api/types";

/**
 * Turns the shared `design` and `imageStyle` controls that staff set in the admin into classes.
 * Every control has an "auto" value that returns the section's original classes unchanged, so a
 * section nobody has touched renders exactly as it did before these controls existed.
 * (`cn` is plain clsx, so helpers pick one set of classes instead of appending overrides.)
 */

export type SectionDesign = SectionContentMap["hero"]["design"];
export type ImageStyle = SectionContentMap["hero"]["imageStyle"];
type Background = SectionDesign["background"];

/** Whether a section is light or dark out of the box. Crossing over remaps its text colours. */
export function defaultFamily(section: LiveSection): "dark" | "light" {
  switch (section.type) {
    case "product_tiles":
    case "business":
    case "faq":
    case "visit":
      return "light";
    case "banner":
      return section.content.tone === "light" || section.content.tone === "accent"
        ? "light"
        : "dark";
    default:
      return "dark";
  }
}

/** Sections whose framed layout has no single background to swap. */
export const FIXED_BACKGROUND = new Set<LiveSection["type"]>(["product_tiles", "business"]);

/** Whether a background choice applies: not for framed sections, nor a full-screen photo hero. */
export function backgroundApplies(section: LiveSection): boolean {
  if (FIXED_BACKGROUND.has(section.type)) return false;
  if (section.type === "hero" && section.content.layout === "cover" && section.content.image)
    return false;
  return true;
}

const FAMILY: Record<Exclude<Background, "auto">, "dark" | "light"> = {
  black: "dark",
  charcoal: "dark",
  gold: "dark",
  image: "dark",
  light: "light",
  white: "light",
  orange: "light",
};

/** Classes for the wrapper every section is rendered in (see SectionShell). */
export function shellClasses(section: LiveSection): string {
  const d = section.content.design;
  const classes: string[] = [];
  if (d.background !== "auto" && backgroundApplies(section)) {
    classes.push(`tone-${d.background}`);
    const family = FAMILY[d.background];
    if (family !== defaultFamily(section))
      classes.push(family === "light" ? "to-light" : "to-dark");
  }
  if (d.hideOn === "mobile") classes.push("max-md:hidden");
  if (d.hideOn === "desktop") classes.push("md:hidden");
  if (d.anchor) classes.push("scroll-mt-12");
  return classes.join(" ");
}

const HEADING_SCALE: Record<SectionDesign["headingSize"], number> = {
  auto: 1,
  small: 0.8,
  large: 1.2,
  xlarge: 1.45,
};

export function shellStyle(design: SectionDesign): CSSProperties | undefined {
  const scale = HEADING_SCALE[design.headingSize];
  return scale === 1 ? undefined : ({ "--hs": scale } as CSSProperties);
}

/** Whether staff picked a dark background (black, charcoal, gold or photo). */
export function pickedDark(design: SectionDesign): boolean {
  return design.background !== "auto" && FAMILY[design.background] === "dark";
}

/** A section's own background/text classes, or none when staff picked a background (the shell paints it). */
export function surface(design: SectionDesign, auto: string): string {
  return design.background === "auto" ? auto : "";
}

const SPACING_Y = {
  none: "py-0",
  small: "py-10 md:py-14",
  medium: "py-16 md:py-20",
  large: "py-24 md:py-32",
  xlarge: "py-32 md:py-44",
} as const;
const SPACING_T = {
  none: "pt-0",
  small: "pt-8 md:pt-12",
  medium: "pt-12 md:pt-16",
  large: "pt-20 md:pt-28",
  xlarge: "pt-28 md:pt-40",
} as const;

/** Vertical padding: the section's own (`auto`) or the size staff picked. */
export function spacing(design: SectionDesign, auto: string, side: "y" | "t" = "y"): string {
  if (design.spacing === "auto") return auto;
  return (side === "y" ? SPACING_Y : SPACING_T)[design.spacing];
}

/* ── Images ─────────────────────────────────────────────────── */

const SHAPES: Record<Exclude<ImageStyle["shape"], "auto">, string> = {
  square: "aspect-square",
  portrait: "aspect-[4/5]",
  tall: "aspect-[3/4]",
  landscape: "aspect-[4/3]",
  wide: "aspect-[16/9]",
  circle: "aspect-square",
};

export function imageAspect(style: ImageStyle, auto: string): string {
  return style.shape === "auto" ? auto : SHAPES[style.shape];
}

const CORNERS = { none: "rounded-none", small: "rounded-xl", large: "rounded-[40px]" } as const;
const TOP_CORNERS = {
  none: "rounded-t-none",
  small: "rounded-t-xl",
  large: "rounded-t-[40px]",
} as const;

/** Corner rounding; a circle always wins. `top` keeps flat bottoms for frames that sit on the section edge. */
export function imageCorners(style: ImageStyle, auto: string, top = false): string {
  if (style.shape === "circle") return "rounded-full";
  if (style.corners === "auto") return auto;
  return (top ? TOP_CORNERS : CORNERS)[style.corners];
}

/** object-fit and focus point for next/image. */
export function imageStyleProps(
  style: Pick<ImageStyle, "focusX" | "focusY"> & { fit?: ImageStyle["fit"] },
): {
  className: string;
  style: CSSProperties;
} {
  return {
    className: style.fit === "contain" ? "object-contain" : "object-cover",
    style: { objectPosition: `${style.focusX}% ${style.focusY}%` },
  };
}

/** Flex share of an image beside text (text + image, banner, split hero). */
export const IMAGE_FLEX: Record<ImageStyle["size"], string> = {
  small: "flex-[0.65_1_280px]",
  medium: "flex-[1_1_420px]",
  large: "flex-[1.45_1_460px]",
  xlarge: "flex-[2_1_520px]",
};
