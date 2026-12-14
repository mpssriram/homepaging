// Prepares the portrait mobile cockpit sequence served at /cockpit-mobile-portrait.
//
// Source frames live in for_mobile_portrait/ (any *.jpg, e.g. ezgif-frame-001.jpg
// or already frame_0001.jpg), exported from the portrait mobile video at a true
// vertical size (720x1280 or 1080x1920). They are copied and renamed to the
// canonical frame_NNNN.jpg scheme so the loader's index math is uniform with the
// desktop/landscape sets. Dimensions are preserved (no resize/stretch).
//
import { copyFile, mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const SRC = path.join(rootDir, "for_mobile_portrait");
const OUT = path.join(rootDir, "public", "cockpit-mobile-portrait");

function frameNumber(fileName) {
  const matches = path.basename(fileName).match(/\d+/g);
  return matches ? Number.parseInt(matches.at(-1), 10) : Number.POSITIVE_INFINITY;
}

async function readSourceFiles() {
  try {
    return (await readdir(SRC))
      .filter((file) => /\.jpe?g$/i.test(file))
      .sort((left, right) => frameNumber(left) - frameNumber(right));
  } catch (error) {
    if (error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

async function main() {
  const sourceFiles = await readSourceFiles();

  if (sourceFiles.length !== 120) {
    throw new Error("Expected 120 JPG frames in " + SRC);
  }

  await mkdir(OUT, { recursive: true });

  let written = 0;

  // 1-based index matches the desktop/landscape pipelines (first sorted frame -> 0001).
  for (let index = 0; index < sourceFiles.length; index += 1) {
    const outName = `frame_${String(index + 1).padStart(4, "0")}.jpg`;
    const outPath = path.join(OUT, outName);

    await copyFile(path.join(SRC, sourceFiles[index]), outPath);
    written += 1;
  }

  console.log(
    `Portrait mobile frames: ${written} written -> ${path.relative(
      rootDir,
      OUT,
    )} (${sourceFiles.length} frames).`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
