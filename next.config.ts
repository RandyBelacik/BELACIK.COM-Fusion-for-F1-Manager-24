import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Native/WASM packages are loaded from node_modules at runtime instead of being bundled.
  serverExternalPackages: ["@electric-sql/pglite", "sql.js", "postgres"],
  // Loaded with fs at runtime (src/ingestion/sqlite.ts), so it must be traced explicitly.
  outputFileTracingIncludes: { "/**": ["./node_modules/sql.js/dist/sql-wasm.wasm"] },
  experimental: {
    serverActions: {
      // Platform limits still apply (Vercel Functions: 20 MiB request body). Larger saves go through
      // the local import helper (npm run import:save). See docs/DATA_EXTRACTION.md.
      bodySizeLimit: "20mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  poweredByHeader: false,
};

export default nextConfig;
