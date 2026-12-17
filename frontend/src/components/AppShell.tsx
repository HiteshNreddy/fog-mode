import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode
} from "react";
import type { DataMode } from "@fog-mode/shared";
import { getPrefersReducedMotion } from "../lib/motion";
import { Button } from "./Button";
import { FogModeLogo } from "./FogModeLogo";
import { WinterCursor } from "./WinterCursor";

export interface NavItem {
  readonly id: string;
  readonly label: string;
}

export interface AppShellProps {
  readonly navItems: readonly NavItem[];
  readonly activeNavId: string;
  readonly onSelectNav: (id: string) => void;
  readonly dataMode: DataMode;
  readonly children: ReactNode;
}

export function AppShell({
  navItems,
  activeNavId,
  onSelectNav,
  dataMode,
  children
}: AppShellProps): React.JSX.Element {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [indicatorStyle, setIndicatorStyle] = useState<{
    width: number;
    left: number;
    opacity: number;
  }>({ width: 0, left: 0, opacity: 0 });

  const navId = useId();
  const navListRef = useRef<HTMLUListElement | null>(null);
  const mobileWrapRef = useRef<HTMLDivElement | null>(null);

  const handleNavClick = (id: string) => {
    onSelectNav(id);
    setMobileMenuOpen(false);
  };

  // Sticky masthead elevation + passive scroll-linked landscape depth CSS variable
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const reduced = getPrefersReducedMotion();

    const updateScroll = () => {
      const y = window.scrollY;
      setIsScrolled(y > 12);
      if (!reduced) {
        const clamped = Math.min(20, Math.round(y * 0.04));
        document.documentElement.style.setProperty("--fm-scroll-y", `${clamped}px`);
      }
    };

    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateScroll);
  }, []);

  // Measure active desktop nav tab for gliding electric-blue underline
  const useSafeLayoutEffect =
    typeof window !== "undefined" ? useLayoutEffect : useEffect;

  useSafeLayoutEffect(() => {
    const list = navListRef.current;
    if (!list) {
      return;
    }
    const activeBtn = list.querySelector<HTMLButtonElement>(
      'button[aria-current="page"]'
    );
    if (!activeBtn) {
      setIndicatorStyle({ width: 0, left: 0, opacity: 0 });
      return;
    }
    setIndicatorStyle({
      width: activeBtn.offsetWidth,
      left: activeBtn.offsetLeft,
      opacity: 1
    });
  }, [activeNavId, navItems]);

  // Outside click and Escape dismissal for mobile menu
  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (
        mobileWrapRef.current &&
        !mobileWrapRef.current.contains(event.target as Node)
      ) {
        setMobileMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen]);

  return (
    <div className="fm-shell">
      <WinterCursor />

      <a className="fm-skip-link" href="#main-content">
        Skip to main content
      </a>

      <header
        className="fm-masthead"
        data-scrolled={isScrolled ? "true" : "false"}
      >
        <div className="fm-masthead-inner" ref={mobileWrapRef}>
          <div className="fm-masthead-row">
            <div className="fm-brand-group">
              <div className="fm-brand" aria-label="Fog Mode primary brand">
                <FogModeLogo size={30} className="fm-brand__logo" />
                <div className="fm-brand__titles">
                  <span className="fm-wordmark">Fog Mode</span>
                </div>
              </div>

              <div className="fm-partner-lockup" aria-label="Event partner branding">
                <img
                  src="/branding/wemakedevs-logo.png"
                  alt="WeMakeDevs partner logo for AWS Winter Hacks"
                  className="fm-partner-logo"
                />
                <span className="fm-partner-label">Built for Winter Hacks</span>
              </div>

              <nav
                id={navId}
                className="fm-nav"
                aria-label="Primary"
                data-open={mobileMenuOpen ? "true" : "false"}
              >
                <div className="fm-nav-track">
                  <ul ref={navListRef} className="fm-nav-list">
                    {navItems.map((item, idx) => {
                      const isActive = item.id === activeNavId;
                      return (
                        <li
                          key={item.id}
                          style={{ "--fm-stagger": idx } as React.CSSProperties}
                        >
                          <button
                            type="button"
                            className="fm-nav-link"
                            aria-current={isActive ? "page" : undefined}
                            onClick={() => handleNavClick(item.id)}
                          >
                            <span>{item.label}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <span
                    className="fm-nav-indicator"
                    aria-hidden="true"
                    style={{
                      width: `${indicatorStyle.width}px`,
                      transform: `translateX(${indicatorStyle.left}px)`,
                      opacity: indicatorStyle.opacity
                    }}
                  />
                </div>
              </nav>
            </div>

            <div className="fm-masthead-actions">
              <span className="fm-mode-tag tabular-nums">{dataMode}</span>
              <Button
                variant="primary"
                size="sm"
                className="fm-header-cta"
                onClick={() => handleNavClick("specimen")}
              >
                Design Specimen
              </Button>
              <button
                type="button"
                className="fm-menu-toggle"
                aria-expanded={mobileMenuOpen}
                aria-controls={navId}
                aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                onClick={() => setMobileMenuOpen((open) => !open)}
              >
                <span>{mobileMenuOpen ? "Close" : "Menu"}</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main id="main-content" className="fm-main" tabIndex={-1}>
        {children}
      </main>

      <footer className="fm-footer">
        <div className="fm-footer-inner">
          <span>
            Fog Mode · Two-Train Connection Risk Assistant · Built for WeMakeDevs × AWS Winter Hacks
          </span>
          <span className="tabular-nums">
            DATA MODE: {dataMode} · Illustrative demo fixtures only
          </span>
        </div>
      </footer>
    </div>
  );
}
