import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Vercel's edge can strip/rewrite the Origin header on forwarded
      // requests. Explicitly trust our own canonical aliases + the per-deploy
      // *.vercel.app URLs so Server Actions invoked from the canonical alias
      // aren't rejected as "cross-origin".
      allowedOrigins: [
        "onyx-take-home-mu.vercel.app",
        "onyx-take-home-wolf-hopkins-projects.vercel.app",
        "onyx-take-home-zevrov-wolf-hopkins-projects.vercel.app",
        "*.vercel.app",
      ],
    },
  },
};

export default nextConfig;
