import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Artisans may link an external photo for a craft; only https is allowed.
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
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
