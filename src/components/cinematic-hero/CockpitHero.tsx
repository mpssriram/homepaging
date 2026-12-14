import {
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
} from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { prefersLightweightView } from "../../lib/graphics";
import { useImagePreloader } from "../../hooks/useImagePreloader";
import { useMobileViewport } from "../../hooks/useMobileViewport";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import {
  clamp,
  COCKPIT_FRAME_COUNT,
  getCockpitFrameSrc,
  getCockpitMobileFrameSrc,
  getCockpitMobilePortraitFrameSrc,
  readCockpitOverride,
} from "../../lib/cinematicSequence";
import { CockpitCanvasSequence } from "./CockpitCanvasSequence";
import { HeroOverlay } from "./HeroOverlay";

// The cockpit swaps to the dedicated mobile sequence below 768px (per the
// responsive brief). The navbar keeps its own default breakpoint.
const COCKPIT_MOBILE_BREAKPOINT = 768;
// A representative mid-sequence frame for the reduced-motion still.
const MOBILE_STATIC_FRAME = 60;

function frameAt(progress: number) {
  return 1 + Math.round(clamp(progress / 0.86, 0, 1) * (COCKPIT_FRAME_COUNT - 1));
}

export function CockpitHero() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const reducedMotion = useReducedMotion();
  const isMobileViewport = useMobileViewport(COCKPIT_MOBILE_BREAKPOINT);
  // A ?cockpitMobile=1 / ?cockpitDesktop=1 URL override forces the branch so the
  // mobile vs desktop path can be confirmed on a real device; otherwise the
  // viewport breakpoint decides. Read once — the query string is stable per load.
  const override = useMemo(() => readCockpitOverride(), []);
  const isMobile =
    override === "mobile"
      ? true
      : override === "desktop"
        ? false
        : isMobileViewport;
  const shouldUseStaticFallback = reducedMotion || prefersLightweightView();
  const getFrameSrc = isMobile
    ? getCockpitMobilePortraitFrameSrc
    : getCockpitFrameSrc;
  // Scroll progress is written here every frame and read by the canvas rAF
  // loop, so the cockpit sequence never drives a React re-render.
  const frameIndexRef = useRef(1);
  const [hasEntered, setHasEntered] = useState(false);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });
  const cueOpacity = useTransform(scrollYProgress, [0, 0.08], [1, 0]);
  const acquireOpacity = useTransform(
    scrollYProgress,
    [0.82, 0.9, 1],
    [0, 1, 1],
  );
  const { failed, getNearestLoadedFrame, preloadFrameWindow } = useImagePreloader({
    frameCount: COCKPIT_FRAME_COUNT,
    getFrameSrc,
    enabled: !shouldUseStaticFallback,
  });

  useMotionValueEvent(scrollYProgress, "change", (progress) => {
    if (shouldUseStaticFallback) {
      return;
    }

    const nextFrame = frameAt(progress);
    frameIndexRef.current = nextFrame;
    preloadFrameWindow(nextFrame);

    if (!hasEntered && progress > 0.02) {
      setHasEntered(true);
    }
  });

  useEffect(() => {
    frameIndexRef.current = frameAt(scrollYProgress.get());
    preloadFrameWindow(frameIndexRef.current);
  }, [isMobile, scrollYProgress, preloadFrameWindow, shouldUseStaticFallback]);

  if (shouldUseStaticFallback) {
    return (
      <section className="static-hero" id="top" ref={sectionRef}>
        {/* prefers-reduced-motion: one representative frame, no scrub, on every
            viewport. The lightweight mobile asset is plenty for a still image. */}
        <img
          src={getCockpitMobileFrameSrc(MOBILE_STATIC_FRAME)}
          alt="Futuristic cockpit overlooking a cyber city"
        />
        <HeroOverlay acquireOpacity={1} hideScrollCue minimal={isMobile} />
      </section>
    );
  }

  return (
    <section className="cockpit-hero" id="top" ref={sectionRef}>
      <motion.div className="sticky-viewport">
        <img className="cockpit-poster" src="/cockpit-poster.webp" alt="" />
        {!failed && (
          <CockpitCanvasSequence
            key={isMobile ? "mobile" : "desktop"}
            frameIndexRef={frameIndexRef}
            frameCount={COCKPIT_FRAME_COUNT}
            getNearestLoadedFrame={getNearestLoadedFrame}
            maxDevicePixelRatio={isMobile ? 1.4 : 1}
            minDevicePixelRatio={isMobile ? 1 : 0.65}
            maxCanvasPixels={isMobile ? 550_000 : 1_100_000}
          />
        )}
        <HeroOverlay
          acquireOpacity={acquireOpacity}
          cueOpacity={cueOpacity}
          hideScrollCue={isMobile || hasEntered}
          minimal={isMobile}
        />
      </motion.div>
    </section>
  );
}
