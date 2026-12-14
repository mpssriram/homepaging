import { copyFile, mkdir } from "node:fs/promises";

// Only the reduced-motion still uses the landscape export.
const output = new URL("../public/cockpit-mobile/", import.meta.url);
await mkdir(output, { recursive: true });
await copyFile(
  new URL("../for_mobile_version/ezgif-frame-060.jpg", import.meta.url),
  new URL("frame_0060.jpg", output),
);
