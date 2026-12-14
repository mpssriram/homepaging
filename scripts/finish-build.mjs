import sharp from "sharp";
import { readFile, writeFile, copyFile, mkdir } from "node:fs/promises";

await mkdir("dist/cockpit-mobile", { recursive: true });
await copyFile("public/cockpit-mobile/frame_0060.jpg", "dist/cockpit-mobile/frame_0060.jpg");

// Only publish expected images. Ignore local experiments and legacy sequences.
await copyFile("public/cockpit-poster.webp", "dist/cockpit-poster.webp");
// Export the 120 frames used by each sequence, retaining the original endpoints.
// Bound parallel encodes so a clean build also fits on small CI workers.
for (const [folder, count, ext, width] of [
  ["cockpit-sequence-optimized", 240, "webp", 1152],
  ["cockpit-mobile-portrait", 120, "jpg", 540],
]) {
  await mkdir("dist/" + folder, { recursive: true });
  const indices = Array.from({ length: 120 }, (_, i) =>
    Math.round(i * (count - 1) / 119) + 1);
  for (let start = 0; start < indices.length; start += 4) {
    await Promise.all(indices.slice(start, start + 4).map(async index => {
      const base = folder + "/frame_" + String(index).padStart(4, "0");
      await sharp("public/" + base + "." + ext)
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 66, effort: 4 })
        .toFile("dist/" + base + ".webp");
    }));
  }
}

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
const site = process.env.SITE_URL || (host && "https://" + host);
let html = await readFile("dist/index.html", "utf8");
if (process.env.VERCEL_ENV === "production") {
  html = html.replace('<html lang="en">', '<html lang="en" data-report-failures>');
}
if (site) {
  const url = new URL(site);
  if (!["http:", "https:"].includes(url.protocol)) throw Error("Invalid SITE_URL");
  html = html.replaceAll('content="/cockpit-poster.webp"', 'content="' + url.origin + '/cockpit-poster.webp"');
}
await writeFile("dist/index.html", html);
const pages = JSON.parse(await readFile("src/pages/metadata.json", "utf8"));
for (const [path, { title, description }] of Object.entries(pages)) {
  if (path === "/") continue;
  const page = html.replaceAll('content="Dev Cell Club"', 'content="' + title + '"')
    .replace("<title>Dev Cell Club</title>", "<title>" + title + "</title>")
    .replaceAll(/content="Dev Cell Club is [^"]+"/g, 'content="' + description + '"')
    .replace("<h1>Dev Cell Club</h1>", "<h1>" + title + "</h1>")
    .replace(/<p>Student developers[^<]+<\/p>/, "<p>" + description + "</p>");
  await writeFile("dist" + path + ".html", page);
}
