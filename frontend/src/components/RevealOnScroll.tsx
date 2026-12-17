import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { getPrefersReducedMotion } from "../lib/motion";

export interface RevealOnScrollProps {
  readonly children: ReactNode;
  readonly staggerIndex?: number;
  readonly variant?: "up" | "scale";
  readonly className?: string;
}

export function RevealOnScroll({
  children,
  staggerIndex = 0,
  variant = "up",
  className
}: RevealOnScrollProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState<boolean>(() =>
    typeof window === "undefined" || getPrefersReducedMotion()
  );

  useEffect(() => {
    if (visible) {
      return;
    }

    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const isInOrNearViewport = (): boolean => {
      const rect = node.getBoundingClientRect();
      return rect.height > 0 && rect.top <= window.innerHeight + 80 && rect.bottom >= -80;
    };

    if (isInOrNearViewport()) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting || entry.intersectionRatio > 0)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.01, rootMargin: "60px 0px 80px 0px" }
    );

    observer.observe(node);

    const onScrollOrResize = () => {
      if (isInOrNearViewport()) {
        setVisible(true);
        observer.disconnect();
      }
    };

    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });

    let resizeObserver: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined" && node.parentElement) {
      resizeObserver = new ResizeObserver(onScrollOrResize);
      resizeObserver.observe(node.parentElement);
    }

    return () => {
      observer.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [visible]);

  const style: CSSProperties & { "--fm-stagger": number } = {
    "--fm-stagger": staggerIndex
  };

  return (
    <div
      ref={ref}
      className={cn(
        "fm-reveal",
        variant === "scale" && "fm-reveal--scale",
        visible && "fm-is-visible",
        className
      )}
      style={style}
    >
      {children}
    </div>
  );
}
