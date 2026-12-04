import Link, { type LinkProps } from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "accent" | "outline" | "light" | "dark" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 select-none";

const variants: Record<Variant, string> = {
  accent: "bg-accent text-ink hover:bg-accent-hover",
  outline: "border border-accent text-accent hover:bg-accent/10",
  light: "bg-mist text-ink hover:bg-white",
  dark: "bg-graphite text-mist hover:bg-charcoal",
  ghost: "text-current hover:bg-current/10",
  danger: "bg-white text-red-700 hover:bg-red-50",
};

const sizes: Record<Size, string> = {
  sm: "min-h-9 px-4 text-sm",
  md: "min-h-11 px-6 text-[17px]",
  lg: "min-h-14 px-8 text-[17px]",
};

export function buttonClasses(variant: Variant = "accent", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export function Button({
  variant = "accent",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClasses(variant, size, className)} {...props} />;
}

export function ButtonLink({
  href,
  variant = "accent",
  size = "md",
  className,
  children,
}: {
  href: LinkProps<string>["href"] | string;
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
}) {
  const classes = buttonClasses(variant, size, className);
  const h = typeof href === "string" ? href : String(href);
  if (/^https?:\/\//.test(h) || h.startsWith("#") || h.startsWith("tg:")) {
    return (
      <a href={h} className={classes}>
        {children}
      </a>
    );
  }
  return (
    // Content-managed links are dynamic strings, so typed routes can't check them at build time.
    <Link href={h as never} className={classes}>
      {children}
    </Link>
  );
}
