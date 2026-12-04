"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body style={{ background: "#000", color: "#f5f5f7", fontFamily: "system-ui, sans-serif" }}>
        <main
          style={{
            minHeight: "100dvh",
            display: "grid",
            placeItems: "center",
            textAlign: "center",
            padding: 24,
          }}
        >
          <div>
            <h1 style={{ fontSize: 32, letterSpacing: "-0.03em" }}>Something went wrong.</h1>
            <p style={{ color: "#a1a1a6" }}>
              Please try again. If it keeps happening, call or message us.
            </p>
            <button
              onClick={reset}
              style={{
                marginTop: 16,
                minHeight: 44,
                padding: "0 24px",
                borderRadius: 999,
                border: 0,
                background: "#e8794f",
                color: "#000",
                fontSize: 16,
              }}
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
