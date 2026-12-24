import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  // Tests never touch a configured or local database.
  test: { env: { PGLITE_DIR: "memory://", DATABASE_URL: "" }, environment: "node", setupFiles: ["tests/helpers/request.ts"], include: ["tests/**/*.test.ts"], testTimeout: 60_000, hookTimeout: 60_000 },
});
