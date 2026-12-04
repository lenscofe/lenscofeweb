import Image from "next/image";
import { Glyph } from "@/components/brand/glyph";
import { cn } from "@/lib/utils";

/** Product image, or a drawn LENS pouch in the coffee's colour until a photo is uploaded. */
export function BagArt({
  imageUrl,
  bagColor,
  name,
  className,
  sizes = "(min-width: 768px) 33vw, 80vw",
  priority,
}: {
  imageUrl: string | null;
  bagColor: string;
  name: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  if (imageUrl) {
    return (
      <div className={cn("relative overflow-hidden", className)}>
        <Image
          src={imageUrl}
          alt={`${name} — LENS whole-bean coffee`}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
        />
      </div>
    );
  }
  const light = isLight(bagColor);
  return (
    <div
      role="img"
      aria-label={`${name} bag`}
      className={cn(
        "relative flex flex-col items-center overflow-hidden rounded-t-[22px] px-4 pt-[18%] pb-[10%]",
        className,
      )}
      style={{ background: bagColor, color: light ? "#1d1d1f" : "#f5f5f7" }}
    >
      <span className="absolute inset-x-0 top-0 h-[8%] border-b border-dashed border-current/30" />
      <span className="absolute inset-0 bg-[linear-gradient(100deg,transparent_30%,rgba(255,255,255,0.08)_45%,transparent_60%)]" />
      <Glyph className="w-[22%]" />
      <span className="mt-[6%] text-[clamp(8px,1.6cqw,11px)] font-semibold tracking-[0.32em]">
        LENS
      </span>
      <span className="mt-auto text-[clamp(14px,4cqw,26px)] font-bold tracking-[-0.04em]">
        {name}.
      </span>
    </div>
  );
}

function isLight(hex: string): boolean {
  const n = parseInt(hex.replace("#", ""), 16);
  const r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}
