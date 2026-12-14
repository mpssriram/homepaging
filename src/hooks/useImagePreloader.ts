import { useCallback, useEffect, useRef, useState } from "react";
import { reportFailure } from "../lib/diagnostics";

export type LoadedFrame = { index: number; image: HTMLImageElement };
type Options = {
  frameCount: number;
  frameStep: number;
  getFrameSrc: (index: number) => string;
  enabled: boolean;
};

const concurrency = 3;
const failureLimit = 6;
const cacheLimit = 16;

// Keep the queue centered on the latest scroll position. Slow connections
// skip obsolete work instead of downloading the entire animation on entry.
export function useImagePreloader({ frameCount, frameStep, getFrameSrc, enabled }: Options) {
  const frames = useRef(new Map<number, HTMLImageElement>());
  const requestWindow = useRef<(center: number) => void>(() => {});
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!enabled) return;
    const cache = frames.current;
    const active = new Map<number, () => void>();
    const attempts = new Map<number, number>();
    const cooling = new Set<number>();
    const timers = new Set<number>();
    let queue: number[] = [];
    let consecutiveFailures = 0;
    let stopped = false;

    function stop() {
      stopped = true;
      timers.forEach(id => window.clearTimeout(id));
      active.forEach(cancel => cancel());
      active.clear();
      cache.clear();
      requestWindow.current = () => {};
    }

    function pump() {
      if (stopped || document.hidden || !navigator.onLine) return;
      while (active.size < concurrency) {
        const index = queue.find(i => !cache.has(i) && !active.has(i) &&
          !cooling.has(i) && (attempts.get(i) ?? 0) < 2);
        if (index === undefined) return;
        const image = new Image();
        image.decoding = "async";
        image.fetchPriority = index === 1 ? "high" : "low";
        const timeout = window.setTimeout(() => finish(false), 10000);
        function detach() {
          window.clearTimeout(timeout);
          image.onload = image.onerror = null;
        }
        active.set(index, () => {
          detach();
          image.removeAttribute("src");
        });
        function finish(ok: boolean) {
          if (stopped || index === undefined) return;
          detach();
          active.delete(index);
          if (ok) {
            consecutiveFailures = 0;
            attempts.delete(index);
            cache.set(index, image);
            if (cache.size > cacheLimit) {
              const farthest = [...cache.keys()].reduce((a, b) =>
                Math.abs(a - queue[0]) > Math.abs(b - queue[0]) ? a : b);
              cache.delete(farthest);
            }
          } else {
            image.removeAttribute("src");
            if (++consecutiveFailures >= failureLimit) {
              stop();
              reportFailure("frames");
              setFailed(true);
              return;
            }
            const count = (attempts.get(index) ?? 0) + 1;
            attempts.set(index, count);
            if (count === 1) {
              cooling.add(index);
              const timer = window.setTimeout(() => {
                timers.delete(timer);
                cooling.delete(index);
                pump();
              }, 1000);
              timers.add(timer);
            }
          }
          pump();
        }
        image.onload = () => finish(true);
        image.onerror = () => finish(false);
        image.src = getFrameSrc(index);
      }
    }

    requestWindow.current = center => {
      const target = 1 + Math.round((center - 1) / frameStep) * frameStep;
      queue = [...new Set([0, 1, -1, 2, -2, 3, -3, 4, -4].map(offset =>
        Math.max(1, Math.min(frameCount, target + offset * frameStep))))];
      pump();
    };
    requestWindow.current(1);
    window.addEventListener("online", pump);
    document.addEventListener("visibilitychange", pump);
    return () => {
      stop();
      window.removeEventListener("online", pump);
      document.removeEventListener("visibilitychange", pump);
    };
  }, [enabled, frameCount, frameStep, getFrameSrc]);

  const preloadFrameWindow = useCallback((center: number) => requestWindow.current(center), []);
  const getNearestLoadedFrame = useCallback((target: number) => {
    let nearest: LoadedFrame | null = null;
    for (const [index, image] of frames.current) {
      if (!nearest || Math.abs(index - target) < Math.abs(nearest.index - target)) {
        nearest = { index, image };
      }
    }
    return nearest;
  }, []);

  return { failed, preloadFrameWindow, getNearestLoadedFrame };
}
