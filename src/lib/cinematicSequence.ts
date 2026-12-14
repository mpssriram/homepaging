// Production exports 120 evenly spaced frames from each original sequence.
export const COCKPIT_FRAME_COUNT = 120;

const frameName = (index: number, ext: "webp" | "jpg") =>
  `frame_${String(index).padStart(4, "0")}.${ext}`;

export const getCockpitFrameSrc = (index: number) =>
  `/cockpit-sequence-optimized/${frameName(Math.round((index - 1) * 239 / 119) + 1, "webp")}`;

export const getCockpitMobilePortraitFrameSrc = (index: number) =>
  `/cockpit-mobile-portrait/${frameName(index, import.meta.env.PROD ? "webp" : "jpg")}`;

export const getCockpitMobileFrameSrc = (index: number) =>
  `/cockpit-mobile/${frameName(index, "jpg")}`;

export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

export type CockpitOverride = "mobile" | "desktop" | null;

// Runtime override read from the URL, so the mobile/desktop branch can be forced
// on a real device against the deployed build:
//   ?cockpitMobile=1  -> force the mobile sequence
//   ?cockpitDesktop=1 -> force the desktop sequence
export function readCockpitOverride(search?: string): CockpitOverride {
  if (typeof window === "undefined" && search === undefined) {
    return null;
  }

  const params = new URLSearchParams(search ?? window.location.search);

  if (params.get("cockpitMobile") === "1") {
    return "mobile";
  }

  if (params.get("cockpitDesktop") === "1") {
    return "desktop";
  }

  return null;
}
