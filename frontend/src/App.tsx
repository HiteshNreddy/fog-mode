import { useCallback, useEffect, useRef, useState } from "react";
import type { DataMode } from "@fog-mode/shared";
import {
  AppShell,
  Badge,
  Card,
  Panel,
  RevealOnScroll,
  SectionHeading,
  SnowfallBackdrop,
  WinterLandscape,
  WinterLoader,
  type NavItem,
  type WinterLoaderResult
} from "./components";
import { ConnectionPreview } from "./components/ConnectionPreview";
import { DesignSpecimen } from "./components/DesignSpecimen";
import { createTripSessionStore, useTripSession } from "./hooks/useTripSession";
import { runViewTransition } from "./lib/motion";

const ACTIVE_DATA_MODE: DataMode = "DEMO_SIMULATED";

const NAV_ITEMS: readonly NavItem[] = [
  { id: "preview", label: "Overview" },
  { id: "specimen", label: "Specimen" },
  { id: "methodology", label: "Methodology" }
];

const NAV_ORDER: Readonly<Record<string, number>> = {
  preview: 0,
  specimen: 1,
  methodology: 2
};

function readInitialNavId(): string {
  if (typeof window === "undefined") {
    return "preview";
  }
  const hash = window.location.hash.replace(/^#/, "");
  if (hash === "specimen" || hash === "methodology" || hash === "overview") {
    return hash === "overview" ? "preview" : hash;
  }
  return "preview";
}

export function App(): React.JSX.Element {
  const [activeNavId, setActiveNavId] = useState<string>(() => readInitialNavId());
  const activeNavRef = useRef<string>(activeNavId);
  const [navDirection, setNavDirection] = useState<"forward" | "back">("forward");
  const [heroStage, setHeroStage] = useState<"waiting" | "ready">(() =>
    typeof window === "undefined" ? "ready" : "waiting"
  );
  const [sessionStore] = useState(() => createTripSessionStore());
  const tripSession = useTripSession(sessionStore);

  useEffect(() => {
    void sessionStore.bootstrap();
  }, [sessionStore]);

  const navigateTo = useCallback(
    (nextId: string, pushHistory = true) => {
      const prevId = activeNavRef.current;
      if (nextId === prevId) {
        return;
      }
      activeNavRef.current = nextId;
      const prevOrder = NAV_ORDER[prevId] ?? 0;
      const nextOrder = NAV_ORDER[nextId] ?? 0;
      setNavDirection(nextOrder < prevOrder ? "back" : "forward");

      if (pushHistory && typeof window !== "undefined") {
        const hashValue = nextId === "preview" ? "#overview" : `#${nextId}`;
        window.history.pushState({ navId: nextId }, "", hashValue);
      }

      runViewTransition(() => {
        setActiveNavId(nextId);
      });
    },
    []
  );

  // Sync browser back & forward history events seamlessly with directional transition
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const onPopState = () => {
      const targetId = readInitialNavId();
      const prevId = activeNavRef.current;
      activeNavRef.current = targetId;
      const prevOrder = NAV_ORDER[prevId] ?? 0;
      const nextOrder = NAV_ORDER[targetId] ?? 0;
      setNavDirection(nextOrder < prevOrder ? "back" : "forward");
      setActiveNavId(targetId);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const handleLoaderComplete = useCallback(
    (result: WinterLoaderResult) => {
      setHeroStage("ready");
      if (result.backendOnline && sessionStore.getSnapshot().offlineMode) {
        void sessionStore.bootstrap();
      }
    },
    [sessionStore]
  );

  return (
    <>
      <WinterLoader onComplete={handleLoaderComplete} />

      <AppShell
        navItems={NAV_ITEMS}
        activeNavId={activeNavId}
        onSelectNav={(id) => navigateTo(id, true)}
        dataMode={ACTIVE_DATA_MODE}
      >
        {/* Persistent upper sky frame: single continuous SnowfallBackdrop never resets across routes */}
        <div
          className="fm-persistent-sky-host"
          data-view={activeNavId === "preview" ? "hero" : "compact"}
        >
          <div className="fm-persistent-snow-frame">
            <SnowfallBackdrop />
          </div>

          <div
            key={activeNavId}
            className="fm-page-stage"
            data-direction={navDirection}
          >
            {activeNavId === "preview" ? (
              <section
                className="fm-sky-band fm-sky-band--hero fm-sky-band--persistent"
                aria-labelledby="hero-route-heading"
              >
                <ConnectionPreview
                  heroStage={heroStage}
                  session={tripSession}
                  onOpenSpecimen={() => navigateTo("specimen", true)}
                  onOpenMethodology={() => navigateTo("methodology", true)}
                />
              </section>
            ) : null}

            {activeNavId === "specimen" ? (
              <DesignSpecimen showBackdrop={false} />
            ) : null}

            {activeNavId === "methodology" ? (
              <div>
                <section className="fm-sky-band fm-sky-band--compact fm-sky-band--persistent">
                  <div className="fm-container fm-sky-band__inner">
                    <div className="fm-hero-lead">
                      <div className="fm-pill-row">
                        <span className="fm-sky-pill">{ACTIVE_DATA_MODE}</span>
                        <span className="fm-sky-pill fm-sky-pill--chai">
                          RISK METHODOLOGY
                        </span>
                      </div>
                      <div className="fm-headline-block">
                        <h1 className="fm-hero-display">
                          How Fog Mode Quantifies Connection Uncertainty
                        </h1>
                      </div>
                      <p className="fm-hero-summary">
                        Deterministic transfer math paired with explicit staleness bounds—never
                        pretending old observations are certain.
                      </p>
                    </div>
                  </div>
                  <WinterLandscape showTrain={false} />
                </section>

                <div className="fm-editorial-band">
                  <div className="fm-container fm-lower-band">
                    <div className="fm-grid-3">
                      <RevealOnScroll staggerIndex={0}>
                        <Card tone="paper">
                          <SectionHeading
                            as="h2"
                            kicker="Step 01"
                            title="Platform Buffers"
                            meta={<Badge tone="SAFE" label="3 / 8 / 10 MIN" />}
                          />
                          <Panel tone="icy">
                            <p className="fm-state-box__body tabular-nums">
                              Same platform adds 3 min; different platforms add 8 min;
                              unknown platforms add 10 min on top of your personal buffer.
                            </p>
                          </Panel>
                        </Card>
                      </RevealOnScroll>
                      <RevealOnScroll staggerIndex={1}>
                        <Card tone="paper">
                          <SectionHeading
                            as="h2"
                            kicker="Step 02"
                            title="Telemetry Staleness"
                            meta={<Badge tone="AT_RISK" label="±2 TO ±17 MIN" />}
                          />
                          <Panel tone="icy">
                            <p className="fm-state-box__body tabular-nums">
                              Uncertainty starts at ±2 min and grows by +1 min per 3 min of
                              telemetry age (capped at ±17 min) so old data flags AT_RISK
                              rather than false certainty.
                            </p>
                          </Panel>
                        </Card>
                      </RevealOnScroll>
                      <RevealOnScroll staggerIndex={2}>
                        <Card tone="paper">
                          <SectionHeading
                            as="h2"
                            kicker="Step 03"
                            title="Fallback Services"
                            meta={<Badge tone="NEUTRAL" label={ACTIVE_DATA_MODE} />}
                          />
                          <Panel tone="icy">
                            <p className="fm-state-box__body">
                              When connections narrow or fail, Fog Mode scans the
                              DEMO_SIMULATED timetable fixture for the earliest feasible
                              service without inventing trains.
                            </p>
                          </Panel>
                        </Card>
                      </RevealOnScroll>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </AppShell>
    </>
  );
}
