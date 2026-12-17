import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export interface SectionHeadingProps {
  readonly kicker?: string;
  readonly title: string;
  readonly description?: string;
  readonly as?: "h1" | "h2" | "h3";
  readonly meta?: ReactNode;
  readonly className?: string;
}

export function SectionHeading({
  kicker,
  title,
  description,
  as: HeadingTag = "h2",
  meta,
  className
}: SectionHeadingProps): React.JSX.Element {
  return (
    <div className={cn("fm-section-heading", className)}>
      <div className="fm-section-heading__copy">
        {kicker ? <p className="fm-section-kicker">{kicker}</p> : null}
        <HeadingTag className="fm-section-title">{title}</HeadingTag>
        {description ? <p className="fm-section-desc">{description}</p> : null}
      </div>
      {meta ? <div>{meta}</div> : null}
    </div>
  );
}
