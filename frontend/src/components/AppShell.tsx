import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode
} from "react";
import type { DataMode } from "@fog-mode/shared";
import { useI18n } from "../i18n";
import { getPrefersReducedMotion } from "../lib/motion";
import { FogModeLogo } from "./FogModeLogo";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { WinterCursor } from "./WinterCursor";

export interface NavItem {
  readonly id: string;
  readonly label: string;
}

export interface AppShellProps {
  readonly navItems: readonly NavItem[];
  readonly activeNavId: string;
  readonly onSelectNav: (id: string) => void;
  readonly dataMode?: DataMode;
  readonly onOpenDemoDrawer?: () => void;
  readonly children: ReactNode;
}

export function AppShell({
  navItems,
  activeNavId,
  onSelectNav,
  dataMode = "DEMO_SIMULATED",
  onOpenDemoDrawer,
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
  const { t } = useI18n();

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
        {t("nav.skipToMain")}
      </a>

      <header
        className="fm-masthead"
        data-scrolled={isScrolled ? "true" : "false"}
      >
        <div className="fm-masthead-inner" ref={mobileWrapRef}>
          <div className="fm-masthead-row">
            <div className="fm-brand-group">
              <div className="fm-brand" aria-label={t("brand.primaryAria")}>
                <FogModeLogo size={30} className="fm-brand__logo" />
                <div className="fm-brand__titles">
                  <span className="fm-wordmark">Fog Mode</span>
                </div>
              </div>

              <nav
                id={navId}
                className="fm-nav"
                aria-label={t("nav.primaryAria")}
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
              <LanguageSwitcher />
              <button
                type="button"
                className="fm-demo-pill"
                data-live={dataMode === "LIVE_RAILKIT" || dataMode === "LIVE" ? "true" : "false"}
                data-mode={dataMode}
                onClick={onOpenDemoDrawer}
                title={dataMode}
              >
                <span className="fm-demo-pill__dot" aria-hidden="true" />
                <span>
                  {dataMode === "LIVE_RAILKIT"
                    ? t("dataMode.LIVE_RAILKIT")
                    : dataMode === "LIVE"
                      ? t("dataMode.LIVE")
                      : t("risk.state.NEUTRAL")}
                </span>
              </button>
              <button
                type="button"
                className="fm-menu-toggle"
                aria-expanded={mobileMenuOpen}
                aria-controls={navId}
                aria-label={mobileMenuOpen ? t("nav.closeMenu") : t("nav.openMenu")}
                onClick={() => setMobileMenuOpen((open) => !open)}
              >
                <span>{mobileMenuOpen ? t("nav.close") : t("nav.menu")}</span>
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
          <span>{t("brand.footerLine")}</span>
          <span className="tabular-nums" title={dataMode} data-mode={dataMode}>
            {dataMode === "LIVE_RAILKIT"
              ? t("brand.footerLiveRailKit")
              : dataMode === "LIVE"
                ? t("brand.footerLive")
                : t("brand.footerDataMode", { mode: t("risk.state.NEUTRAL") })}
          </span>
        </div>
      </footer>
    </div>
  );
}
