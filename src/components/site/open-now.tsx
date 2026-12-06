"use client";

import { useEffect, useState } from "react";
import { isOpenNow } from "@/lib/hours";

/**
 * "Open now" / "Closed now" from the shop's opening hours, in Addis Ababa time. Computed in the
 * browser after load (pages are cached, so the server can't know the visitor's "now"), refreshed
 * every minute, and hidden entirely when the hours text can't be read for sure.
 */
export function OpenNow({ hours }: { hours: string }) {
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    const update = () => setOpen(isOpenNow(hours, new Date()));
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, [hours]);

  if (open === null) return null;
  return (
    <p className="flex items-center gap-2 text-[15px] font-medium">
      <span aria-hidden className="relative flex size-2.5">
        {open && (
          <span className="absolute inline-flex size-full rounded-full bg-[#34c759] opacity-60 motion-safe:animate-ping" />
        )}
        <span
          className={`relative inline-flex size-2.5 rounded-full ${open ? "bg-[#34c759]" : "bg-fog"}`}
        />
      </span>
      {open ? "Open now" : "Closed now"}
    </p>
  );
}
