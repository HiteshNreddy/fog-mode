import type { RiskState } from "@fog-mode/shared";
import { cn } from "../lib/cn";

export type BadgeTone = RiskState | "NEUTRAL";

export interface BadgeProps {
  readonly tone: BadgeTone;
  readonly label?: string;
  readonly className?: string;
}

const DEFAULT_LABELS: Readonly<Record<BadgeTone, string>> = {
  SAFE: "Safe",
  AT_RISK: "At Risk",
  MISSED: "Missed",
  NEUTRAL: "DEMO_SIMULATED"
};

const TONE_CLASSES: Readonly<Record<BadgeTone, string>> = {
  SAFE: "fm-badge--safe",
  AT_RISK: "fm-badge--at-risk",
  MISSED: "fm-badge--missed",
  NEUTRAL: "fm-badge--neutral"
};

export function Badge({ tone, label, className }: BadgeProps): React.JSX.Element {
  const displayLabel = label ?? DEFAULT_LABELS[tone];

  return (
    <span
      className={cn("fm-badge", TONE_CLASSES[tone], className)}
      data-state-key={tone}
    >
      <span className="fm-badge__dot" aria-hidden="true" />
      <span>{displayLabel}</span>
    </span>
  );
}
