import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";

export type ButtonVariant = "primary" | "secondary" | "destructive";
export type ButtonSize = "sm" | "md";
export type ButtonFeedback = "idle" | "success" | "error";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly loading?: boolean;
  readonly feedback?: ButtonFeedback;
  readonly children: ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  type = "button",
  loading = false,
  feedback = "idle",
  disabled,
  className,
  children,
  ...rest
}: ButtonProps): React.JSX.Element {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-feedback={feedback !== "idle" ? feedback : undefined}
      className={cn(
        "fm-btn",
        `fm-btn--${variant}`,
        size === "sm" && "fm-btn--sm",
        className
      )}
      {...rest}
    >
      {loading ? <span className="fm-btn__spinner" aria-hidden="true" /> : null}
      {feedback === "success" && !loading ? <span aria-hidden="true">✓</span> : null}
      <span>{children}</span>
    </button>
  );
}
