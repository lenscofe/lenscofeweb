import type { SectionContentMap } from "@/api/types";
import { spacing, surface } from "@/lib/design";
import { cn } from "@/lib/utils";

type Item = SectionContentMap["testimonials"]["items"][number];

export function TestimonialsSection({ content }: { content: SectionContentMap["testimonials"] }) {
  const items = content.items.filter((i) => i.quote.trim());
  if (items.length === 0) return null;
  const single = items.length === 1;

  return (
    <section
      aria-label={content.title || undefined}
      className={cn(
        surface(content.design, "bg-[#0A0A0A]"),
        spacing(content.design, "py-20 md:py-28"),
      )}
    >
      <div className="container-lens">
        {content.title && (
          <h2
            className={cn(
              "sec-head reveal text-[calc(clamp(36px,5vw,56px)*var(--hs,1))] leading-[1.02] font-bold tracking-[-0.04em]",
              single && "text-center",
            )}
          >
            {content.title}
          </h2>
        )}
        {single ? (
          <Quote item={items[0]} featured className={cn(content.title && "mt-12 md:mt-16")} />
        ) : (
          <ul
            className={cn(
              "grid gap-4 md:grid-cols-2",
              items.length > 2 && items.length !== 4 && "lg:grid-cols-3",
              content.title && "mt-10 md:mt-14",
            )}
          >
            {items.map((item, i) => (
              <li key={i} className="reveal flex">
                <Quote item={item} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Quote({
  item,
  featured,
  className,
}: {
  item: Item;
  featured?: boolean;
  className?: string;
}) {
  return (
    <figure
      className={cn(
        featured
          ? "reveal mx-auto flex max-w-[860px] flex-col items-center text-center"
          : "flex w-full flex-col rounded-[22px] border border-[var(--card-line,#1F1F1F)] bg-[var(--card,#141414)] p-7 md:p-8",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "text-accent font-serif leading-none italic",
          featured ? "h-12 text-[96px]" : "h-8 text-[64px]",
        )}
      >
        &ldquo;
      </span>
      <blockquote
        className={cn(
          "text-mist mt-4 font-serif italic",
          featured
            ? "text-[clamp(30px,4.4vw,48px)] leading-[1.12] tracking-[-0.01em]"
            : "mb-8 text-[24px] leading-[1.25] md:text-[26px]",
        )}
      >
        <p>{item.quote}</p>
      </blockquote>
      <figcaption
        className={cn(
          "flex items-center gap-3",
          featured ? "mt-10" : "border-charcoal mt-auto border-t pt-5",
        )}
      >
        <span
          aria-hidden
          className="bg-charcoal text-silver flex size-10 shrink-0 items-center justify-center rounded-full text-[15px] font-semibold"
        >
          {item.name.trim().charAt(0).toUpperCase()}
        </span>
        <span className="text-left">
          <span className="block text-[15px] font-semibold">{item.name}</span>
          {item.role && <span className="text-ash block text-[13px]">{item.role}</span>}
        </span>
      </figcaption>
    </figure>
  );
}
