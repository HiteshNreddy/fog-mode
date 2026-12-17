import { useEffect, useState } from "react";
import { checkBackendHealth } from "../lib/fogModeApi";
import { getPrefersReducedMotion } from "../lib/motion";
import { Badge } from "./Badge";
import { ErrorState } from "./FeedbackStates";
import { FogModeLogo } from "./FogModeLogo";
import { PixelSnowflake } from "./PixelArtAccents";
import { SnowfallBackdrop } from "./SnowfallBackdrop";

export type LoaderPhase = "loading" | "error" | "exiting" | "done";

export interface WinterLoaderResult {
  readonly backendOnline: boolean;
}

export interface WinterLoaderProps {
  readonly simulateFailure?: boolean;
  readonly onComplete: (result: WinterLoaderResult) => void;
}

const PRELOAD_ASSETS = [
  "/art/loader-snowflake.png",
  "/branding/wemakedevs-logo.png",
  "/art/train-desktop-flow.png",
  "/art/train-mobile.png"
] as const;

const ANTI_FLICKER_MIN_MS = 320;

function preloadImage(src: string): Promise<void> {
  if (typeof Image === "undefined") {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = src;
  });
}

export function WinterLoader({
  simulateFailure = false,
  onComplete
}: WinterLoaderProps): React.JSX.Element | null {
  const [phase, setPhase] = useState<LoaderPhase>("loading");
  const [stageIndex, setStageIndex] = useState<number>(0);
  const [errorDetail, setErrorDetail] = useState<string>("");
  const [attempt, setAttempt] = useState<number>(0);
  const [allowRetryRecovery, setAllowRetryRecovery] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      onComplete({ backendOnline: false });
      setPhase("done");
      return;
    }

    let cancelled = false;
    const timers: number[] = [];
    const reduced = getPrefersReducedMotion();
    const startedAt = performance.now();

    const runInit = async () => {
      setPhase("loading");
      setStageIndex(1);

      const urlParams = new URLSearchParams(window.location.search);
      const forcedError =
        !allowRetryRecovery &&
        (simulateFailure || urlParams.get("loader") === "error");

      await Promise.all(PRELOAD_ASSETS.map(preloadImage));
      if (cancelled) {
        return;
      }

      setStageIndex(2);
      if (forcedError) {
        setErrorDetail(
          "Could not verify winter dispatch workspace initialization. Retry to reconnect."
        );
        setPhase("error");
        return;
      }

      let backendOnline = false;
      try {
        await checkBackendHealth(550);
        backendOnline = true;
      } catch {
        backendOnline = false;
      }

      if (cancelled) {
        return;
      }

      setStageIndex(3);
      const elapsed = performance.now() - startedAt;
      const targetMinMs = reduced ? 16 : ANTI_FLICKER_MIN_MS;
      const remainingMs = Math.max(0, targetMinMs - elapsed);

      const t1 = window.setTimeout(() => {
        if (cancelled) {
          return;
        }
        setPhase("exiting");
        onComplete({ backendOnline });
        const t2 = window.setTimeout(() => {
          if (!cancelled) {
            setPhase("done");
          }
        }, reduced ? 16 : 420);
        timers.push(t2);
      }, remainingMs);
      timers.push(t1);
    };

    void runInit();
    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [attempt, simulateFailure, allowRetryRecovery, onComplete]);

  if (phase === "done") {
    return null;
  }

  const stageLabel =
    stageIndex <= 1
      ? "Preparing Indian winter rail assets…"
      : stageIndex === 2
        ? "Checking Milestone 3 dispatch engine…"
        : "Dispatch environment ready";

  const progressPct = stageIndex <= 1 ? 35 : stageIndex === 2 ? 72 : 100;

  return (
    <div
      className="fm-loader-overlay"
      data-phase={phase}
      role="dialog"
      aria-modal="true"
      aria-label="Fog Mode initialization"
    >
      <SnowfallBackdrop />

      <div className="fm-loader-center">
        <div className="fm-loader-brand">
          <FogModeLogo />
          <span className="fm-wordmark">Fog Mode</span>
          <Badge tone="NEUTRAL" label="DEMO_SIMULATED" />
        </div>

        {phase === "error" ? (
          <ErrorState
            title="Initialization interrupted"
            message={errorDetail}
            retryLabel="Retry dispatch setup"
            onRetry={() => {
              setAllowRetryRecovery(true);
              setAttempt((prev) => prev + 1);
            }}
          />
        ) : (
          <>
            <div className="fm-loader-flake-stage" aria-hidden="true">
              <img
                src="/art/loader-snowflake.png"
                alt=""
                className="fm-loader-giant-flake"
                width={176}
                height={176}
              />
            </div>

            <p className="fm-hero-eyebrow" role="status" aria-live="polite">
              {stageLabel}
            </p>
            <div className="fm-loader-progress-track" aria-hidden="true">
              <div
                className="fm-loader-progress-fill"
                style={{ width: `${progressPct}%` }}
              />
              <span
                className="fm-loader-flake-runner"
                style={{ left: `${progressPct}%` }}
              >
                <PixelSnowflake size={18} />
              </span>
            </div>
          </>
        )}
      </div>

      <div className="fm-loader-train-stage" aria-hidden="true">
        <img
          src="/art/train-desktop-flow.png"
          alt=""
          className="fm-loader-train-img"
          width={1720}
          height={396}
        />
        <span className="fm-loader-snowbank" />
      </div>
    </div>
  );
}
