import { test, expect } from "@playwright/test";
import config from "../vercel.json" with { type: "json" };

test.beforeEach(async ({ page }) => {
  const headers = Object.fromEntries(config.headers.find(rule => rule.source === "/(.*)")!.headers.map(h => [h.key.toLowerCase(), h.value]));
  await page.route("**/*", async route => {
    if (!route.request().url().startsWith("http://127.0.0.1:4187/")) return route.abort();
    if (!route.request().isNavigationRequest()) return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), ...headers } });
  });
});

test("Explore opens the schedule after the route transition", async ({ page }) => {
  await page.goto("/community");
  await expect(page.locator("#community-value a")).toHaveCount(4);
  await page.locator('#community-value a[href="/events#upcoming-schedule"]').click();
  await expect(page.locator("#upcoming-schedule")).toBeInViewport();
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Events | Dev Cell Club");
  await expect(page.locator('meta[name="twitter:description"]')).toHaveAttribute("content", /open labs/);
  await expect(page.locator('#upcoming-schedule a[href^="mailto:"]')).toHaveCount(4);
  await page.goBack();
  await expect(page).toHaveTitle("Community | Dev Cell Club");
  await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute("content", "Community | Dev Cell Club");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Join a session/);
});

test("HTML entry points preserve query strings and anchors on clean routes", async ({ page }) => {
  for (const path of ["index", "team", "community", "events", "projects"]) {
    const clean = path === "index" ? "" : path;
    const hash = path === "events" ? "#upcoming-schedule" : "#top";
    await page.goto("/" + path + ".html?from=test" + hash);
    await expect(page).toHaveURL("/" + clean + "?from=test" + hash);
    await expect(page.locator(hash)).toBeAttached();
    await expect(page).not.toHaveTitle(/not found/i);
  }
  await page.goto("/missing.html");
  await expect(page).toHaveTitle(/not found/i);
});

test("mobile routes have titles, valid anchors and no script errors", async ({ page }) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => {
    if (/Content Security Policy/i.test(msg.text())) errors.push(msg.text());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["team", "community", "about", "projects", "events", "missing", ""]) {
    await page.goto("/" + path, { waitUntil: "domcontentloaded" });
    const name = path === "missing" ? "Page not found" : path === "about" ? "Community" : path.slice(0,1).toUpperCase() + path.slice(1);
    await expect(page).toHaveTitle((name ? name + " | " : "") + "Dev Cell Club");
    await expect(page.locator("#root main").first()).toBeAttached();
    expect(await page.locator('a[href^="#"]').evaluateAll(links =>
      links.map(a => a.getAttribute("href")!).filter(hash => !document.getElementById(hash.slice(1)))
    ), path).toEqual([]);
  }
  expect(errors).toEqual([]);
});
