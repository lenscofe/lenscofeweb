import Link from "next/link";
import { Glyph } from "@/components/brand/glyph";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
      <Glyph className="text-mist w-10" />
      <h1 className="text-4xl font-bold tracking-[-0.035em]">Nothing brewing here.</h1>
      <p className="text-ash">We couldn&apos;t find that page.</p>
      <Link href="/" className="text-accent hover:underline">
        Back to LENS ›
      </Link>
    </main>
  );
}
