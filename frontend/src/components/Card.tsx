import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";

export type SurfaceTone = "paper" | "icy" | "ruled";

export interface CardProps extends HTMLAttributes<HTMLElement> {
  readonly tone?: SurfaceTone;
  readonly as?: "section" | "article" | "div";
  readonly exiting?: boolean;
  readonly staggerIndex?: number;
  readonly children: ReactNode;
}

export function Card({
  tone = "paper",
  as: Component = "section",
  exiting = false,
  staggerIndex,
  className,
  style,
  children,
  ...rest
}: CardProps): React.JSX.Element {
  const mergedStyle =
    staggerIndex !== undefined
      ? { ...style, "--fm-stagger": staggerIndex } as React.CSSProperties
      : style;

  return (
    <Component
      className={cn(
        "fm-card",
        tone === "icy" && "fm-card--icy",
        tone === "ruled" && "fm-card--ruled",
        className
      )}
      data-exiting={exiting ? "true" : undefined}
      style={mergedStyle}
      {...rest}
    >
      {children}
    </Component>
  );
}

export interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  readonly tone?: "paper" | "icy";
  readonly children: ReactNode;
}

export function Panel({
  tone = "paper",
  className,
  children,
  ...rest
}: PanelProps): React.JSX.Element {
  return (
    <div
      className={cn("fm-panel", tone === "icy" && "fm-panel--icy", className)}
      {...rest}
    >
      {children}
    </div>
  );
}
