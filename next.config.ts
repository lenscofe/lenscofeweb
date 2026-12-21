import type { NextConfig } from "next";
import { publicEnv } from "./src/env";

/**
 * Host that serves product and homepage images (object storage).
 * Defaults to AletCloud object storage, so images the admin uploads still show if the
 * variable is missing. Only the host is matched (any bucket path on it): a bucket name
 * that doesn't match the setting exactly used to make every uploaded image fail.
 */
const media = new URL(process.env.NEXT_PUBLIC_MEDIA_URL || "https://s3.aletcloud.com");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  env: {
    // Names this build's painted 3D pictures, kept in visitors' browsers (see
    // components/site/story/art-cache.ts): a new build paints them afresh.
    NEXT_PUBLIC_ART_VERSION: process.env.NEXT_PUBLIC_ART_VERSION || String(Date.now()),
  },
  // Self-contained server bundle for Docker / AletCloud app hosting.
  // The Docker image runs the standalone server (NEXT_OUTPUT=standalone is set in the Dockerfile).
  // Buildpack hosts such as AletCloud run `next start`, which needs the regular build output.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  typedRoutes: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    // Inside AletCloud, s3.aletcloud.com resolves to an internal address, and Next.js
    // refuses to optimise images from private IPs unless this is on (every admin-uploaded
    // image returned 400). Safe here: remotePatterns limits the optimiser to the storage host.
    dangerouslyAllowLocalIP: true,
    remotePatterns: [
      {
        protocol: media.protocol.replace(":", "") as "http" | "https",
        hostname: media.hostname,
        port: media.port,
        pathname: "/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        // No other site may show these pages inside its own…
        source: "/((?!preview$).*)",
        headers: [{ key: "X-Frame-Options", value: "DENY" }],
      },
      {
        // …except the preview, inside our admin.
        source: "/preview",
        headers: [
          { key: "Content-Security-Policy", value: `frame-ancestors ${publicEnv.adminOrigin}` },
        ],
      },
    ];
  },
};

export default nextConfig;
