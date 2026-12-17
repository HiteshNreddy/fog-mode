import { useEffect, useRef, useState, type CSSProperties } from "react";
import { getSupportsFinePointer, usePrefersReducedMotion } from "../lib/motion";

export type CursorVariant = "default" | "button" | "link" | "card";

interface TrailParticle {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

interface BurstParticle {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
}

const MAX_TRAIL_PARTICLES = 14;
const BURST_VECTORS: readonly [number, number][] = [
  [-18, -14],
  [0, -22],
  [18, -14],
  [20, 8],
  [0, 18],
  [-20, 8]
];

export function resolveCursorVariant(target: EventTarget | null): CursorVariant {
  if (typeof Element === "undefined" || !(target instanceof Element)) {
    return "default";
  }
  if (target.closest("a, .fm-nav-link, .fm-subnav-tab, .fm-text-action")) {
    return "link";
  }
  if (target.closest("button, [role='button'], .fm-btn, input, select")) {
    return "button";
  }
  if (
    target.closest(
      ".fm-card, .fm-snow-card, .fm-facts-card, .fm-dispatch-frame, .fm-alert-card, .fm-panel"
    )
  ) {
    return "card";
  }
  return "default";
}

export function WinterCursor(): React.JSX.Element | null {
  const reducedMotion = usePrefersReducedMotion();
  const [enabled, setEnabled] = useState<boolean>(false);
  const [visible, setVisible] = useState<boolean>(false);
  const [variant, setVariant] = useState<CursorVariant>("default");
  const [pressed, setPressed] = useState<boolean>(false);
  const [trail, setTrail] = useState<readonly TrailParticle[]>([]);
  const [bursts, setBursts] = useState<readonly BurstParticle[]>([]);

  const reticleRef = useRef<HTMLDivElement | null>(null);
  const targetPos = useRef({ x: -100, y: -100 });
  const currentPos = useRef({ x: -100, y: -100 });
  const nextIdRef = useRef(1);
  const lastTrailAtRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    setEnabled(!reducedMotion && getSupportsFinePointer());
  }, [reducedMotion]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      return;
    }

    let frameId = 0;
    let active = true;

    const animate = () => {
      if (!active) {
        return;
      }
      const dx = targetPos.current.x - currentPos.current.x;
      const dy = targetPos.current.y - currentPos.current.y;
      currentPos.current.x += dx * 0.28;
      currentPos.current.y += dy * 0.28;

      if (reticleRef.current) {
        reticleRef.current.style.transform = `translate3d(${currentPos.current.x.toFixed(1)}px, ${currentPos.current.y.toFixed(1)}px, 0)`;
      }
      frameId = window.requestAnimationFrame(animate);
    };

    const scheduleRemoval = (callback: () => void, delayMs: number) => {
      const id = window.setTimeout(callback, delayMs);
      timersRef.current.push(id);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== "mouse" && event.pointerType !== "pen") {
        setVisible(false);
        return;
      }
      const firstShow = currentPos.current.x < 0;
      targetPos.current = { x: event.clientX, y: event.clientY };
      if (firstShow) {
        currentPos.current = { x: event.clientX, y: event.clientY };
      }
      setVisible(true);
      const hoveredEl =
        typeof document !== "undefined"
          ? document.elementFromPoint(event.clientX, event.clientY) ?? event.target
          : event.target;
      setVariant(resolveCursorVariant(hoveredEl));

      const now = performance.now();
      if (now - lastTrailAtRef.current > 45) {
        lastTrailAtRef.current = now;
        const pid = nextIdRef.current++;
        setTrail((prev) => [...prev.slice(-(MAX_TRAIL_PARTICLES - 1)), { id: pid, x: event.clientX, y: event.clientY }]);
        scheduleRemoval(() => {
          setTrail((prev) => prev.filter((item) => item.id !== pid));
        }, 460);
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== "mouse" && event.pointerType !== "pen") {
        return;
      }
      setPressed(true);
      setVisible(true);
      const baseX = event.clientX;
      const baseY = event.clientY;
      const newBursts: BurstParticle[] = BURST_VECTORS.map(([dx, dy]) => ({
        id: nextIdRef.current++,
        x: baseX,
        y: baseY,
        dx,
        dy
      }));
      const burstIds = new Set(newBursts.map((b) => b.id));
      setBursts((prev) => [...prev.slice(-12), ...newBursts]);
      scheduleRemoval(() => {
        setBursts((prev) => prev.filter((b) => !burstIds.has(b.id)));
      }, 440);
    };

    const onPointerUp = () => {
      setPressed(false);
    };

    const onMouseLeave = () => {
      setVisible(false);
    };

    const onBlur = () => {
      setVisible(false);
      setPressed(false);
    };

    const onFocus = () => {
      if (targetPos.current.x >= 0) {
        setVisible(true);
      }
    };

    frameId = window.requestAnimationFrame(animate);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    document.addEventListener("mouseleave", onMouseLeave);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);

    return () => {
      active = false;
      window.cancelAnimationFrame(frameId);
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("mouseleave", onMouseLeave);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, [enabled]);

  if (!enabled) {
    return null;
  }

  return (
    <div className="fm-cursor-root" aria-hidden="true">
      {trail.map((dot) => (
        <span
          key={dot.id}
          className="fm-cursor-trail-dot"
          style={{ left: `${dot.x}px`, top: `${dot.y}px` }}
        />
      ))}

      {bursts.map((burst) => {
        const burstStyle: CSSProperties & { "--fm-bx": string; "--fm-by": string } = {
          left: `${burst.x}px`,
          top: `${burst.y}px`,
          "--fm-bx": `${burst.dx}px`,
          "--fm-by": `${burst.dy}px`
        };
        return <span key={burst.id} className="fm-cursor-burst-particle" style={burstStyle} />;
      })}

      <div
        ref={reticleRef}
        className="fm-cursor-reticle"
        data-visible={visible ? "true" : "false"}
        data-variant={variant}
        data-pressed={pressed ? "true" : "false"}
      >
        <span className="fm-cursor-glyph" />
      </div>
    </div>
  );
}
