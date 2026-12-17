import { useEffect, useState, type CSSProperties } from "react";
import { PixelSnowflake } from "./PixelArtAccents";

interface SnowParticle {
  readonly id: number;
  readonly leftPct: number;
  readonly sizePx: number;
  readonly opacity: number;
  readonly durationSec: number;
  readonly delaySec: number;
  readonly driftPx: number;
  readonly swayPx: number;
  readonly swayDurationSec: number;
  readonly desktopOnly?: boolean;
  readonly kind?: "dot" | "flake";
}

function buildParticles(): readonly SnowParticle[] {
  const particles: SnowParticle[] = [];
  const total = 96;

  const flakeSlots = new Map<number, { size: number; opacity: number }>([
    [2, { size: 18, opacity: 0.88 }],
    [13, { size: 20, opacity: 0.86 }],
    [27, { size: 16, opacity: 0.84 }],
    [41, { size: 22, opacity: 0.9 }],
    [54, { size: 17, opacity: 0.86 }],
    [68, { size: 20, opacity: 0.88 }],
    [82, { size: 26, opacity: 0.94 }],
    [91, { size: 18, opacity: 0.86 }]
  ]);

  const sizes = [3, 4, 5, 4, 6, 3, 5, 4, 7, 4];

  for (let i = 0; i < total; i += 1) {
    const id = i + 1;
    const flakeSpec = flakeSlots.get(id);
    // Distribute both horizontally and vertically across initial frame so snow fills the whole sky at t=0
    const col = (i * 17) % total;
    const leftPct = Number((1 + (col / total) * 97.5).toFixed(1));
    const durationSec = 9 + ((i * 5) % 11);
    const phaseFraction = ((i % 12) + ((i * 3) % 7) * 0.14) / 12;
    const delaySec = Number((-durationSec * (phaseFraction % 0.96)).toFixed(2));
    const driftPx = (i % 2 === 0 ? 1 : -1) * (10 + ((i * 3) % 12));
    const swayPx = (i % 3 === 0 ? 1 : -1) * (7 + ((i * 7) % 8));
    const swayDurationSec = Number((2.6 + ((i * 3) % 7) * 0.25).toFixed(2));
    const desktopOnly = i % 3 === 1 || (i > 64 && i % 2 === 0);

    particles.push({
      id,
      leftPct,
      sizePx: flakeSpec ? flakeSpec.size : (sizes[i % sizes.length] ?? 4),
      opacity: flakeSpec ? flakeSpec.opacity : Number((0.76 + ((i * 7) % 24) / 100).toFixed(2)),
      durationSec,
      delaySec,
      driftPx,
      swayPx,
      swayDurationSec,
      desktopOnly,
      kind: flakeSpec ? "flake" : "dot"
    });
  }

  return particles;
}

const SNOW_PARTICLES = buildParticles();

type SnowRunnerVariables = CSSProperties & {
  "--fm-snow-drift": string;
};

type SnowSwayVariables = CSSProperties & {
  "--fm-snow-sway": string;
};

export function SnowfallBackdrop(): React.JSX.Element {
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsPaused(document.hidden);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return (
    <div
      className="fm-snow-layer"
      aria-hidden="true"
      data-paused={isPaused ? "true" : "false"}
    >
      {SNOW_PARTICLES.map((particle) => {
        const isFlake = particle.kind === "flake";
        const runnerStyle: SnowRunnerVariables = {
          left: `${particle.leftPct}%`,
          width: `${particle.sizePx}px`,
          height: `${particle.sizePx}px`,
          animationDuration: `${particle.durationSec}s`,
          animationDelay: `${particle.delaySec}s`,
          "--fm-snow-drift": `${particle.driftPx}px`
        };

        const swayStyle: SnowSwayVariables = {
          width: `${particle.sizePx}px`,
          height: `${particle.sizePx}px`,
          opacity: particle.opacity,
          animationDuration: `${particle.swayDurationSec}s`,
          animationDelay: `${(particle.delaySec * 0.4).toFixed(2)}s`,
          "--fm-snow-sway": `${particle.swayPx}px`
        };

        return (
          <span
            key={particle.id}
            className={[
              "fm-snow-runner",
              particle.desktopOnly ? "fm-snowflake--desktop-only" : ""
            ]
              .filter(Boolean)
              .join(" ")}
            style={runnerStyle}
          >
            <span
              className={isFlake ? "fm-snowflake-icon" : "fm-snowflake"}
              style={swayStyle}
            >
              {isFlake ? <PixelSnowflake size={particle.sizePx} /> : null}
            </span>
          </span>
        );
      })}
    </div>
  );
}
