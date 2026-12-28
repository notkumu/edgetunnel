import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  workers: 2,
  reporter: "list",
  use: { colorScheme: "light", locale: "zh-CN", timezoneId: "Asia/Shanghai" },
  projects: (["chromium", "firefox", "webkit"] as const).map((browserName) => ({
    name: browserName,
    use: {
      browserName,
      ...(browserName === "chromium" && process.env.LOCAL_CHROME
        ? { channel: "chrome" }
        : {}),
    },
  })),
});
