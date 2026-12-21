/**
 * Public configuration, inlined into the browser bundle at build time.
 * Changing any NEXT_PUBLIC_* value needs a rebuild.
 */
export const publicEnv = {
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  apiUrl: (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, ""),
  /** Where the admin runs: the only site that may show /preview. */
  adminOrigin: new URL(
    process.env.NEXT_PUBLIC_ADMIN_URL ||
      (process.env.NODE_ENV === "production"
        ? "https://admin.lenscofe.com"
        : "http://localhost:5174"),
  ).origin,
  telegramBotUsername: process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || undefined,
};
