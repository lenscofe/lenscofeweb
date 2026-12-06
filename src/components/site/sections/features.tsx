import type { SectionContentMap } from "@/api/types";
import { roman } from "@/lib/product";
import { spacing, surface } from "@/lib/design";
import { cn } from "@/lib/utils";

/** Column layout per item count, so rows never end with a lonely card where it can be avoided. */
const COLUMNS: Record<number, string> = {
  1: "max-w-[560px]",
  2: "md:grid-cols-2",
  3: "md:grid-cols-3",
  4: "md:grid-cols-2 lg:grid-cols-4",
};

export function FeaturesSection({ content }: { content: SectionContentMap["features"] }) {
  const items = content.items.filter((i) => i.title.trim());
  if (items.length === 0) return null;

  return (
    <section
      aria-label={content.title || undefined}
      className={cn(surface(content.design, "bg-ink"), spacing(content.design, "py-20 md:py-28"))}
    >
      <div className="container-lens">
        {(content.eyebrow || content.title) && (
          <div className="sec-head reveal max-w-[720px]">
            {content.eyebrow && <p className="eyebrow text-accent">{content.eyebrow}</p>}
            {content.title && (
              <h2 className="mt-3 text-[calc(clamp(36px,5vw,56px)*var(--hs,1))] leading-[1.02] font-bold tracking-[-0.04em]">
                {content.title}
              </h2>
            )}
          </div>
        )}
        <ul
          className={cn(
            "grid gap-4",
            (content.eyebrow || content.title) && "mt-10 md:mt-14",
            COLUMNS[items.length] ?? "md:grid-cols-2 lg:grid-cols-3",
          )}
        >
          {items.map((item, i) => (
            <li
              key={i}
              className="reveal flex flex-col rounded-[22px] border border-[var(--card-line,#1F1F1F)] bg-[var(--card,#141414)] p-7 md:p-8"
            >
              <span aria-hidden className="text-accent font-serif text-[40px] leading-none italic">
                {roman(i + 1)}.
              </span>
              <h3 className="mt-8 text-[22px] leading-tight font-semibold tracking-[-0.02em]">
                {item.title}
              </h3>
              {item.text && (
                <p className="text-ash mt-2.5 text-[15px] leading-relaxed md:text-[17px]">
                  {item.text}
                </p>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
