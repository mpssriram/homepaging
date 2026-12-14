import { readFile, writeFile, copyFile, mkdir } from "node:fs/promises";

await mkdir("dist/cockpit-mobile", { recursive: true });
await copyFile("public/cockpit-mobile/frame_0060.jpg", "dist/cockpit-mobile/frame_0060.jpg");

// Only publish expected images. Ignore local experiments and legacy sequences.
await copyFile("public/cockpit-poster.webp", "dist/cockpit-poster.webp");
for (const [folder, count, ext] of [
  ["cockpit-sequence-optimized", 240, "webp"],
  ["cockpit-mobile-portrait", 120, "jpg"],

]) {
  await mkdir("dist/" + folder, { recursive: true });
  for (let i = 1; i <= count; i++) {
    const file = folder + "/frame_" + String(i).padStart(4, "0") + "." + ext;
    const bytes = await readFile("public/" + file);
    const valid = ext === "jpg"
      ? bytes[0] === 255 && bytes[1] === 216
      : bytes.toString("ascii", 8, 12) === "WEBP";
    if (!valid) throw new Error("Unexpected image format in " + file);
    await writeFile("dist/" + file, bytes);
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
