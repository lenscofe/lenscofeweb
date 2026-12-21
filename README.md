# LENS website

The public website for **LENS Coffee** (`lenscoffee.et`), a roaster in Addis Ababa that sells whole roasted beans. Visitors browse coffees, order single bags for delivery or pickup, send bulk enquiries and follow their order.

All data comes from the [LENS API](https://github.com/lenscofe/backend). This app has no database and no secrets apart from the shared cache-refresh key.

|            |                                                                                |
| ---------- | ------------------------------------------------------------------------------ |
| Framework  | Next.js 16.5 (App Router, Cache Components, Turbopack), React 19.3, TypeScript |
| Styling    | Tailwind CSS 4.3                                                               |
| API client | `openapi-fetch`, with types generated from the API's `openapi.json`            |
| Tests      | Vitest                                                                         |

## Quick start

Requirements: Node.js 22.12+, and the API running locally (see the backend README).

```bash
cp .env.example .env    # set REVALIDATE_SECRET to the same value as the API's
npm install
npm run dev             # http://localhost:3000
```

## How it works

```
Browser ──► Next.js (this app) ──► LENS API  (server-side reads, cached)
   └──────────────────────────────► LENS API  (checkout + bulk form, straight from the browser)
LENS API ──► POST /api/revalidate  (when data changes: refresh the cache)
```

- **Reads** (`src/api/server.ts`):
  - The catalogue, homepage sections and shop settings are fetched on the server and cached with `"use cache"` and tags (`catalog`, `site-content`, `shop-settings`).
  - Every visitor is served from memory.
  - When staff save a product, publish the homepage or change settings, or when stock changes, the API calls `POST /api/revalidate` with `REVALIDATE_SECRET`. The site then shows the change on the next request.
- **Order status page:** never cached.
- **Writes** go straight from the browser to the API (`src/api/browser.ts`). The API allows this origin through CORS and applies its own validation and rate limits. A checkout reuses its idempotency key on retry, so a flaky connection can't create two orders.
- **Rendering:**
  - Each page has a static shell that is prerendered at build time. The data parts stream in at request time inside `<Suspense>`.
  - The build never contacts the API, so CI and Docker builds work anywhere.
  - If the API is down, visitors see a friendly "We'll be right back" page.
- **Types:** `src/api/schema.d.ts` is generated from the API contract. After the API changes, run `npm run api:types` and commit the result. `OPENAPI_URL` can point at a file or URL; the default is `../backend/openapi.json`.

## Environment

| Variable                            | When    | Purpose                                                                                                      |
| ----------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SITE_URL`              | build   | Canonical URL, sitemap, metadata                                                                             |
| `NEXT_PUBLIC_API_URL`               | build   | API address used by browsers                                                                                 |
| `NEXT_PUBLIC_MEDIA_URL`             | build   | Image host allowed by `next/image` (the object storage bucket)                                               |
| `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` | build   | "Order on Telegram" links                                                                                    |
| `NEXT_PUBLIC_ADMIN_URL`             | build   | The admin, the only site allowed to show `/preview` (its live preview). Default `https://admin.lenscofe.com` |
| `API_URL`                           | runtime | Server-side API address, e.g. `http://api:4000` in Docker. Defaults to `NEXT_PUBLIC_API_URL`                 |
| `REVALIDATE_SECRET`                 | runtime | Shared with the API, which uses it to trigger cache refreshes                                                |

## Scripts

| Command                           | Purpose                                  |
| --------------------------------- | ---------------------------------------- |
| `npm run dev` / `build` / `start` | Develop, build, run the production build |
| `npm run check`                   | Typecheck, lint and tests                |
| `npm run api:types`               | Regenerate API types from `openapi.json` |

## Project layout

```
src/
  app/
    (site)/          home, /beans/[slug], /bag (checkout), /order/[code] (status)
    api/             revalidate (called by the API), health
  api/               server reads (cached), browser client, generated types
  components/        site/ sections and pages, ui/ buttons and fields, brand/
  lib/               money formatting, cart (localStorage), order status timeline
```

## Deploy

The production image is a Next.js standalone server on port 3000. It runs as a non-root user under tini, with a health check on `/api/health`.

```bash
docker build \
  --build-arg NEXT_PUBLIC_SITE_URL=https://lenscoffee.et \
  --build-arg NEXT_PUBLIC_API_URL=https://api.lenscoffee.et \
  --build-arg NEXT_PUBLIC_MEDIA_URL=https://<bucket public URL> \
  --build-arg NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=lens_coffee_bot \
  -t lens-web .
docker run -e API_URL=http://api:4000 -e REVALIDATE_SECRET=... -p 3000:3000 lens-web
```

- **Instances:** run a single instance. The page cache is kept in memory, and the API refreshes it with one call.
- **Proxy:** put a reverse proxy in front for HTTPS (Caddy in the LENS deployment). It must not buffer responses, so streaming works.
- **Full setup:** the AletCloud setup is described in the backend repo's `deploy/` guide.
