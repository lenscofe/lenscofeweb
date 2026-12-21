import type { SectionContentMap } from "@/api/types";
import { BulkForm } from "@/components/site/bulk-form";
import { spacing } from "@/lib/design";
import { cn } from "@/lib/utils";

export function BusinessSection({
  content,
  coffeeNames,
}: {
  content: SectionContentMap["business"];
  coffeeNames: string[];
}) {
  return (
    <section id="business" className="bg-mist text-graphite scroll-mt-12 px-2.5 py-2.5 md:p-3">
      <div
        className={cn(
          "flex flex-col gap-4 bg-white px-6 md:px-14",
          spacing(content.design, "py-14 md:py-20"),
        )}
      >
        <div className="mx-auto w-full max-w-[880px]">
          <p className="text-accent-strong text-[15px] font-semibold md:text-[17px]">
            {content.eyebrow}
          </p>
          <h2 className="mt-3 text-[calc(clamp(36px,5vw,48px)*var(--hs,1))] leading-[1.05] font-bold tracking-[-0.035em]">
            {content.title}
          </h2>
          {content.text && (
            <p className="text-fog mt-3 max-w-[560px] text-[17px] leading-relaxed md:text-[19px]">
              {content.text}
            </p>
          )}

          <BulkForm coffeeNames={coffeeNames} />
        </div>
      </div>
    </section>
  );
}
