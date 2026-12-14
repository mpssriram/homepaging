import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  projects: [
    { name: "chromium", use: { browserName: "chromium", channel: process.platform === "win32" ? "msedge" : undefined } },
    ...(process.env.CI ? [
      { name: "firefox", use: { browserName: "firefox" as const } },
      { name: "webkit", use: { browserName: "webkit" as const } },
    ] : []),
  ],
  use: {
    baseURL: "http://127.0.0.1:4187",
  },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4187 --strictPort",
    url: "http://127.0.0.1:4187",
  },
});
