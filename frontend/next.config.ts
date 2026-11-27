import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Next.js's dev server refuses to start a second instance from the
  // same `.next` directory even on a different port ("Another next dev
  // server is already running"). The Playwright e2e suite starts its own
  // dev server on a dedicated port (see e2e/playwright.config.ts) while
  // a developer may already have one running normally for manual use —
  // giving the e2e instance its own build output directory avoids that
  // collision instead of requiring the developer to stop their own server.
  distDir: process.env.E2E_DIST_DIR ? ".next-e2e" : ".next",
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
