import type { SectionContentMap } from "@/api/types";
import { spacing, surface } from "@/lib/design";
import { cn } from "@/lib/utils";

const COLUMNS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-3",
  4: "grid-cols-2 md:grid-cols-4",
};

export function StatsSection({ content }: { content: SectionContentMap["stats"] }) {
  const items = content.items.filter((i) => i.value.trim());
  if (items.length === 0) return null;

  return (
    <section
      aria-label={content.title || undefined}
      className={cn(surface(content.design, "bg-ink"), spacing(content.design, "py-20 md:py-24"))}
    >
      <div className="container-lens">
        {content.title && (
          <h2 className="sec-head reveal max-w-[720px] text-[calc(clamp(32px,4.5vw,48px)*var(--hs,1))] leading-[1.05] font-bold tracking-[-0.04em]">
            {content.title}
          </h2>
        )}
        <dl
          className={cn(
            "reveal grid gap-x-6 gap-y-10",
            COLUMNS[items.length] ?? COLUMNS[4],
            content.title && "mt-10 md:mt-14",
          )}
        >
          {items.map((item, i) => (
            <div
              key={i}
              className="border-charcoal flex min-w-0 flex-col-reverse justify-end border-t pt-6"
            >
              <dt className="text-ash mt-3 text-[15px] leading-snug md:text-[17px]">
                {item.label}
              </dt>
              <dd className="text-[clamp(36px,5vw,72px)] leading-none font-bold tracking-[-0.05em] break-words">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
