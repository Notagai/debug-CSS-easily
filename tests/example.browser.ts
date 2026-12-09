import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test("the flexbox example updates its diagnosis after applying the fix", async ({ page }) => {
  await page.route("https://example.test/examples/flex-overflow.html", (route) => route.fulfill({
    contentType: "text/html",
    body: readFileSync(new URL("../examples/flex-overflow.html", import.meta.url), "utf8"),
  }));
  await page.route("https://example.test/dist/index.js", (route) => route.fulfill({
    contentType: "text/javascript",
    body: readFileSync(new URL("../dist/index.js", import.meta.url), "utf8"),
  }));

  await page.goto("https://example.test/examples/flex-overflow.html");
  const report = page.locator("#result");
  await expect(report).toContainText("flex-auto-minimum");
  await expect(report).toContainText("ancestor-clipping");
  await page.getByRole("button").click();
  await expect(page.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  await expect(report).toContainText("flex-main-size");
  await expect(report).not.toContainText("flex-auto-minimum");
  await expect(report).not.toContainText("ancestor-clipping");
});
