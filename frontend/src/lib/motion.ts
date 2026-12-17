import { useEffect, useRef, useState } from "react";

export const MOTION_TOKENS = {
  durations: {
    instantMs: 90,
    fastMs: 160,
    baseMs: 260,
    moderateMs: 400,
    slowMs: 640
  },
  easings: {
    standard: "cubic-bezier(0.22, 1, 0.36, 1)",
    exit: "cubic-bezier(0.4, 0, 1, 1)",
    spring: "cubic-bezier(0.34, 1.38, 0.64, 1)"
  },
  staggerStepMs: 55
} as const;

export function getPrefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function getSupportsFinePointer(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  const hasCoarseWidth = window.innerWidth < 768;
  const hasTouch = typeof navigator !== "undefined" && navigator.maxTouchPoints > 0;
  return (
    !hasCoarseWidth &&
    !hasTouch &&
    window.matchMedia("(pointer: fine) and (hover: hover)").matches
  );
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => getPrefersReducedMotion());

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

/**
 * Smoothly interpolates displayed integers (e.g., delay minutes or slack) on state changes.
 * Immediately snaps under prefers-reduced-motion or SSR.
 */
export function useAnimatedNumber(target: number, durationMs = 340): number {
  const [displayValue, setDisplayValue] = useState<number>(target);
  const currentRef = useRef<number>(target);

  useEffect(() => {
    if (getPrefersReducedMotion() || typeof window === "undefined") {
      currentRef.current = target;
      setDisplayValue(target);
      return;
    }

    const startValue = currentRef.current;
    if (startValue === target) {
      return;
    }

    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Standard ease-out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startValue + (target - startValue) * eased);
      currentRef.current = next;
      setDisplayValue(next);
      if (t < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        currentRef.current = target;
        setDisplayValue(target);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [target, durationMs]);

  return displayValue;
}

let activeTransition: {
  finished: Promise<void>;
  ready?: Promise<void>;
  skipTransition?: () => void;
} | null = null;

function isViewTransitionAbortError(error: unknown): boolean {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    return error.name === "AbortError";
  }
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

/**
 * Runs a state transition using View Transitions API when available, falling back cleanly
 * and safely handling AbortError cancellation on rapid navigation without silencing other errors.
 */
export function runViewTransition(update: () => void): void {
  if (getPrefersReducedMotion() || typeof document === "undefined") {
    update();
    return;
  }

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => {
      finished: Promise<void>;
      ready?: Promise<void>;
      skipTransition?: () => void;
    };
  };

  if (typeof doc.startViewTransition === "function") {
    try {
      activeTransition?.skipTransition?.();
      const transition = doc.startViewTransition(() => {
        update();
      });
      activeTransition = transition;

      void transition.ready?.catch((error: unknown) => {
        if (!isViewTransitionAbortError(error)) {
          return Promise.reject(error);
        }
        return undefined;
      });

      void transition.finished
        .catch((error: unknown) => {
          if (!isViewTransitionAbortError(error)) {
            return Promise.reject(error);
          }
          return undefined;
        })
        .finally(() => {
          if (activeTransition === transition) {
            activeTransition = null;
          }
        });
      return;
    } catch {
      update();
      return;
    }
  }

  update();
}
