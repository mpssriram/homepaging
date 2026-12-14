import { test, expect, type Page } from "@playwright/test";
import diagnostics from "../api/diagnostics.js";

test.beforeEach(async ({ page }) => {
  await page.route("https://**/*", route => route.abort());
});

async function scrollToDrone(page: Page) {
  await page.goto("/");
  await page.locator(".cockpit-hero").waitFor();
  await page.evaluate(() => window.scrollTo({ top: innerHeight * 2.35, behavior: "instant" }));
}

test("the split 3D modules render on WebGL devices", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  const supported = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(gl);
  });
  test.skip(!supported, "WebGL2 unavailable on this runner");
  await page.locator(".cockpit-hero").waitFor();
  await page.evaluate(() => scrollTo({ top: innerHeight * 2.35, behavior: "instant" }));
  await expect(page.locator(".home-drone-hero canvas")).toBeInViewport();
  await expect(page.getByRole("heading", { name: /Build with the cell/i })).toBeVisible();
  expect(errors).toEqual([]);
});

test("missing drone bundle leaves the introduction and navigation usable", async ({ page }) => {
  // Exercise the import even on CI machines with no GPU.
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === "webgl2" && !this.isConnected) return { getExtension: () => null };
      return original.call(this, type, ...args);
    } as typeof original;
  });
  await page.route("**/HomeDroneHero-*.js", r => r.abort());
  await scrollToDrone(page);
  await expect(page.getByRole("button", { name: /retry the animation/ })).toBeVisible();
  await page.getByRole("link", { name: "Enter Community", exact: true }).first().click();
  await expect(page.locator("#community-title")).toBeVisible();
});

test("frame outage stops requests and preserves a poster", async ({ page }) => {
  const reports: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.setAttribute("data-report-failures", "");
    });
  });
  await page.route("**/api/diagnostics", async route => {
    const request = route.request();
    reports.push(request.headers()["x-devcell-failure"]);
    await route.fulfill({ status: 204 });
  });
  let requests = 0;
  await page.route("**/frame_*", r => { requests++; return r.abort(); });
  await page.goto("/");
  await expect(page.locator(".cockpit-poster")).toBeVisible();
  await expect.poll(() => requests).toBeGreaterThanOrEqual(6);
  await expect(page.locator(".hero-canvas")).toHaveCount(0);
  const stopped = requests;
  for (let i = 0; i < 20; i++) {
    await page.evaluate(y => scrollTo({ top: y, behavior: "instant" }), i * 45);
    await page.waitForTimeout(30);
  }
  expect(requests).toBe(stopped);
  expect(stopped).toBeLessThanOrEqual(8);
  expect(reports).toEqual(["frames"]);
  expect(await page.locator(".cockpit-poster").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test("diagnostics accepts only known, same-origin POST categories", () => {
  function submit(category: string, origin = "https://example.test", method = "POST") {
    return diagnostics.fetch(new Request("https://example.test/api/diagnostics", {
      method,
      headers: { origin, "X-DevCell-Failure": category },
    })).status;
  }
  expect(submit("frames")).toBe(204);
  expect(submit("unexpected")).toBe(400);
  expect(submit("frames", "https://other.test")).toBe(403);
  expect(submit("frames", undefined, "GET")).toBe(405);
});

test("intermittent frame failures do not disable a healthy sequence", async ({ page }) => {
  let requests = 0;
  let failed = 0;
  await page.route("**/frame_*", route => {
    if (++requests % 4 === 0) {
      failed++;
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/");
  await page.locator(".hero-canvas").waitFor();
  for (let i = 1; i <= 12; i++) {
    await page.evaluate(step => scrollTo({ top: step * innerHeight / 12, behavior: "instant" }), i);
    await page.waitForTimeout(100);
  }
  await expect.poll(() => failed).toBeGreaterThan(6);
  await expect(page.locator(".hero-canvas")).toBeVisible();
});

test("no WebGL leaves usable content without unhandled exceptions", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.includes("webgl") ? null : original.call(this, type, ...args);
    } as typeof original;
  });
  await scrollToDrone(page);
  await expect(page.getByRole("heading", { name: "Build with the cell." })).toBeInViewport();
  await page.waitForTimeout(400);
  expect(errors).toEqual([]);
});

test("reduced motion uses a single still and Escape restores mobile focus", async ({ page }) => {
  const frames: string[] = [];
  page.on("request", r => { if (r.url().includes("frame_")) frames.push(r.url()); });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const toggle = page.locator(".cockpit-mobile-menu-button");
  await toggle.click();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(frames).toHaveLength(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test("switching sequence discards desktop canvas and idle loading stays bounded", async ({ page }) => {
  const frames: string[] = [];
  page.on("request", r => { if (r.url().includes("frame_")) frames.push(r.url()); });
  await page.goto("/");
  await expect.poll(() => frames.length).toBeGreaterThanOrEqual(5);
  const canvas = await page.locator(".hero-canvas").elementHandle();
  await page.waitForTimeout(500);
  expect(frames.length).toBeLessThanOrEqual(5);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => frames.some(url => url.includes("mobile-portrait"))).toBeTruthy();
  expect(await canvas!.evaluate(c => c.isConnected)).toBe(false);
});

test("contact is available without JavaScript", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  await page.route("https://**/*", r => r.abort());
  await page.goto("/");
  await expect(page.getByText("hello@devcell.club")).toBeVisible();
  await page.close();
});
