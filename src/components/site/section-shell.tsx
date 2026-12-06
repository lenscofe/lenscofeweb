import Image from "next/image";
import type { ReactNode } from "react";
import type { LiveSection } from "@/api/types";
import { backgroundApplies, shellClasses, shellStyle } from "@/lib/design";
import { cn } from "@/lib/utils";

/**
 * Wraps every section with the shared design controls from the admin: background (colour or
 * photo), heading size, alignment, entrance animation, anchor and hide-on-phone/computer.
 * With every control on "auto" it adds nothing visible, so untouched sections look as before.
 */
export function SectionShell({ section, children }: { section: LiveSection; children: ReactNode }) {
  const d = section.content.design;
  const photo =
    d.background === "image" && d.backgroundImage && backgroundApplies(section)
      ? d.backgroundImage
      : null;
  return (
    <div
      id={d.anchor || undefined}
      data-section={section.type}
      data-align={d.align === "auto" ? undefined : d.align}
      data-anim={d.animation === "auto" ? undefined : d.animation}
      className={cn(shellClasses(section), photo && "relative isolate") || undefined}
      style={shellStyle(d)}
    >
      {photo && (
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <Image src={photo} alt="" fill sizes="100vw" className="object-cover" />
          <div
            className="absolute inset-0"
            style={{ backgroundColor: `rgb(0 0 0 / ${d.overlay}%)` }}
          />
        </div>
      )}
      {children}
    </div>
  );
}
