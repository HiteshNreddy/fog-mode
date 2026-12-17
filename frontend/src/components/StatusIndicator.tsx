import type { DataMode } from "@fog-mode/shared";
import { cn } from "../lib/cn";

export type StatusTone = "simulated" | "stale" | "neutral";

export interface StatusIndicatorProps {
  readonly mode?: DataMode;
  readonly label: string;
  readonly detail?: string;
  readonly tone?: StatusTone;
  readonly className?: string;
}

export function StatusIndicator({
  mode,
  label,
  detail,
  tone = mode === "DEMO_SIMULATED" ? "simulated" : "neutral",
  className
}: StatusIndicatorProps): React.JSX.Element {
  return (
    <span className={cn("fm-status-indicator", className)} data-tone={tone}>
      <span className="fm-status-indicator__pip" aria-hidden="true" />
      <span>{label}</span>
      {detail ? <span className="tabular-nums">· {detail}</span> : null}
    </span>
  );
}
