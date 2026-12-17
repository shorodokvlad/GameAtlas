import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "**/*.spec.ts",
  use: { baseURL: "http://127.0.0.1:5173", channel: process.env.CHROME },
  webServer: {
    command: "npm run dev -- --port 5173 --strictPort",
    reuseExistingServer: true,
    port: 5173,
  },
});
