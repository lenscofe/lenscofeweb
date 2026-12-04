"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Small-screen bar that appears once the buy panel has scrolled up out of view, and hides again
 * at the footer. Its button brings the buy panel back.
 */
export function StickyBuyBar({
  targetId,
  name,
  price,
}: {
  targetId: string;
  name: string;
  price: string | null;
}) {
  const [panelAbove, setPanelAbove] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);

  useEffect(() => {
    const panel = document.getElementById(targetId);
    if (!panel) return;
    const panelObserver = new IntersectionObserver(([entry]) =>
      setPanelAbove(!entry.isIntersecting && entry.boundingClientRect.top < 0),
    );
    panelObserver.observe(panel);

    const footer = document.querySelector("footer");
    const footerObserver = new IntersectionObserver(([entry]) =>
      setFooterVisible(entry.isIntersecting),
    );
    if (footer) footerObserver.observe(footer);

    return () => {
      panelObserver.disconnect();
      footerObserver.disconnect();
    };
  }, [targetId]);

  const show = panelAbove && !footerVisible;

  function backToPanel() {
    const panel = document.getElementById(targetId);
    if (!panel) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    panel.focus({ preventScroll: true });
  }

  return (
    <div
      aria-hidden={!show}
      inert={!show}
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-white/8 bg-[rgba(22,22,23,0.85)] backdrop-blur-xl backdrop-saturate-150 transition-transform duration-300 ease-out motion-reduce:transition-none md:hidden",
        show ? "translate-y-0" : "translate-y-full",
      )}
    >
      <div className="flex items-center gap-4 pt-3 pr-[max(1.25rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))]">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold tracking-[-0.01em]">{name}</p>
          {price && <p className="text-ash text-[13px]">{price}</p>}
        </div>
        <Button variant="light" onClick={backToPanel}>
          Buy
        </Button>
      </div>
    </div>
  );
}
