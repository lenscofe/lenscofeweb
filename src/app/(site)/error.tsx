"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Shown when the API can't be reached. Visitors can retry without losing their bag. */
export default function SiteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="container-lens flex min-h-[70vh] flex-col items-center justify-center gap-5 text-center">
      <h1 className="text-[clamp(32px,5vw,48px)] font-bold tracking-[-0.035em]">
        We&apos;ll be right back.
      </h1>
      <p className="text-ash max-w-[440px] text-[17px]">
        Our shop is taking a short break. Your bag is saved. Please try again in a moment.
      </p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
