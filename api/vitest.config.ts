import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["**/*.{test,spec}.ts"],
    // Runs before any test module is imported, so hermetic env vars are in
    // place before src/config/env.ts calls dotenv.config().
    setupFiles: ["./tests/setup/testEnv.ts"],
    coverage: {
      include: ["src/**"],
    },
  },
});
