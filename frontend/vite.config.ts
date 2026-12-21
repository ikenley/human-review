import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const apiUrlPrefix = "https://review.ikenley.com"; //"http://localhost:8090";

export default defineConfig({
  plugins: [react()],
  base: "/",
  build: {
    // buildspec.yml syncs frontend/dist to the site bucket
    outDir: "dist",
  },
  server: {
    // PUBLIC_BASE_URL in the API's .env.example points here, so email links
    // from a local API open the local UI.
    port: 3000,
    proxy: {
      "/api": { target: apiUrlPrefix, changeOrigin: true },
      "/auth/api": { target: "http://localhost:8088", changeOrigin: true },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
  },
});
