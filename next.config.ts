import type { NextConfig } from "next";
import { resolveBuildInfo } from "./scripts/build-number.mjs";

async function nextConfig(): Promise<NextConfig> {
  const buildInfo = await resolveBuildInfo();
  return {
    cacheComponents: true,
    partialPrefetching: true,
    // Native/WASM packages are loaded from node_modules at runtime instead of being bundled.
    serverExternalPackages: ["@electric-sql/pglite", "sql.js", "postgres"],
    // Loaded with fs at runtime (src/ingestion/sqlite.ts), so it must be traced explicitly.
    outputFileTracingIncludes: {
      "/**": ["./node_modules/sql.js/dist/sql-wasm.wasm"],
    },
    experimental: {
      serverActions: {
        // Saves are parsed in the browser; only the gzip dataset (capped at 4 MB) is posted. Vercel
        // Hobby rejects bodies over 4.5 MB anyway. See docs/DATA_EXTRACTION.md.
        bodySizeLimit: "4.5mb",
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
    // Shown in the footer as "Build 0.1.N". See scripts/build-number.mjs.
    env: {
      NEXT_PUBLIC_BUILD_VERSION: buildInfo.version,
      NEXT_PUBLIC_BUILD_SHA: buildInfo.sha ?? "",
    },
  };
}

export default nextConfig;
