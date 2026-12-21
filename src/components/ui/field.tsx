import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** "room": see-through, on a coffee-coloured page (/business). */
type Tone = "light" | "dark" | "room";

const inputTone: Record<Tone, string> = {
  light: "border-silver bg-white text-graphite placeholder:text-fog focus:border-graphite",
  dark: "border-transparent bg-charcoal text-mist placeholder:text-fog focus:border-accent",
  // (Options keep dark words: some browsers draw the open list on white.)
  room: "border-white/20 bg-white/10 text-white placeholder:text-white/55 focus:border-white/70 [&>option]:bg-white [&>option]:text-[#1d1d1f]",
};

export function Field({
  label,
  error,
  hint,
  tone = "light",
  className,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex flex-col gap-1.5 text-[13px]",
        tone === "light" ? "text-fog" : tone === "room" ? "text-white/75" : "text-ash",
        className,
      )}
    >
      <span>{label}</span>
      {children}
      {error ? (
        <span
          role="alert"
          className={cn("text-[13px]", tone === "room" ? "text-[#ffc2b3]" : "text-red-500")}
        >
          {error}
        </span>
      ) : hint ? (
        <span className="text-xs">{hint}</span>
      ) : null}
    </label>
  );
}

export function Input({
  tone = "light",
  className,
  ...props
}: ComponentProps<"input"> & { tone?: Tone }) {
  return (
    <input
      className={cn(
        "min-h-12 w-full rounded-xl border px-3.5 text-[17px] transition-colors outline-none",
        inputTone[tone],
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({
  tone = "light",
  className,
  ...props
}: ComponentProps<"textarea"> & { tone?: Tone }) {
  return (
    <textarea
      className={cn(
        "min-h-24 w-full rounded-xl border px-3.5 py-3 text-[17px] outline-none",
        inputTone[tone],
        className,
      )}
      {...props}
    />
  );
}

export function Select({
  tone = "light",
  className,
  ...props
}: ComponentProps<"select"> & { tone?: Tone }) {
  return (
    <select
      className={cn(
        "min-h-12 w-full rounded-xl border px-3 text-[17px] outline-none",
        inputTone[tone],
        className,
      )}
      {...props}
    />
  );
}
