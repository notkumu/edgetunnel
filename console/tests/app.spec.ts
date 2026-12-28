import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const url = pathToFileURL(resolve("dist/index.html")).href;
const sample = (x: unknown) => ({
  name: "data.json",
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify(x)),
});
for (const width of [390, 1366]) {
  test.describe("viewport " + width, () => {
    test.use({ viewport: { width, height: 844 } });
    test("offline navigation, filters and appearance", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (r) => {
        if (/^https?:/.test(r.url())) errors.push("unexpected network request");
      });
      await page.goto(url);
      await expect(page.getByText("演示数据")).toBeVisible();
      await expect(page.getByRole("img", { name: /24 小时/ })).toBeVisible();
      await page.getByText("30 天", { exact: true }).click();
      await expect(page.getByRole("img", { name: /30 天/ })).toBeVisible();
      await page.getByRole("button", { name: "切换主题" }).click();
      await expect(page.locator("html")).toHaveClass(/m-theme-dark/);
      const navigate = async (name: string) =>
        page.locator("nav:visible").getByText(name, { exact: true }).click();
      await navigate("活动日志");
      await page.getByRole("combobox").selectOption("Admin_Login");
      await expect(page.locator(".entry")).toHaveCount(25);
      await page.getByText("下一页").click();
      await page.getByPlaceholder("搜索地区、日期或事件").fill("NO_MATCH");
      await expect(page.getByText("没有匹配的记录")).toBeVisible();
      await navigate("配置详情");
      await expect(page.getByText("检查结果")).toBeVisible();
      await navigate("设置");
      await page.getByText("清空快照").click();
      await expect(page.getByText("无数据", { exact: true })).toBeVisible();
      await expect(page.getByLabel("导出摘要")).toBeDisabled();
      await navigate("设置");
      await page.getByRole("button", { name: "恢复演示" }).click();
      await expect(page.getByText("演示数据")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      expect(errors).toEqual([]);
    });
    test("atomic import, redaction and safe export", async ({ page }) => {
      await page.goto(url);
      const input = page.locator("input[type=file]");
      await input.setInputFiles([
        sample([
          {
            TYPE: "Get_SUB",
            TIME: 1700000000000,
            URL: "PRIVATE_FIXTURE",
            CC: "JP Example",
          },
        ]),
        sample({ 协议类型: "trojan", UUID: "PRIVATE_FIXTURE" }),
      ]);
      await expect(page.getByText("本地快照")).toBeVisible();
      await expect(page.getByText("TROJAN")).toBeVisible();
      await expect(page.locator(".entry")).toHaveCount(1);
      await input.setInputFiles([sample({}), sample([])]);
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(page.getByText("TROJAN")).toBeVisible();
      await expect(page.locator("body")).not.toContainText("PRIVATE_FIXTURE");
      const received = page.waitForEvent("download");
      await page.getByLabel("导出摘要").click();
      const text = await readFile(await (await received).path(), "utf8");
      expect(text).not.toContain("PRIVATE_FIXTURE");
      expect(JSON.parse(text).events).toEqual({ Get_SUB: 1 });
      await input.setInputFiles(sample([]));
      await expect(page.locator(".entry")).toHaveCount(0);
      await expect(page.getByText("TROJAN")).toHaveCount(0);
      await expect(page.getByRole("alert")).toHaveCount(0);
    });
  });
}
