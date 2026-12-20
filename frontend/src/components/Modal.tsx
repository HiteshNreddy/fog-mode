import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../i18n";
import { getPrefersReducedMotion } from "../lib/motion";
import { Button } from "./Button";

export interface ModalProps {
  readonly open: boolean;
  readonly title: string;
  readonly subtitle?: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children
}: ModalProps): React.JSX.Element | null {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const { t } = useI18n();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
      return;
    }
    if (!rendered) {
      return;
    }
    if (getPrefersReducedMotion()) {
      setRendered(false);
      return;
    }
    setClosing(true);
    const timer = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
    }, 170);
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  useEffect(() => {
    if (!open || typeof document === "undefined") {
      return;
    }
    const previousFocus = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus?.();
    };
  }, [open, onClose]);

  if (!rendered) {
    return null;
  }

  return (
    <div
      className="fm-modal-backdrop"
      data-closing={closing ? "true" : "false"}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="fm-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="fm-modal-header">
          <div>
            {subtitle ? <p className="fm-section-kicker">{subtitle}</p> : null}
            <h2 id={titleId} className="fm-section-title">
              {title}
            </h2>
          </div>
          <Button variant="secondary" size="sm" onClick={onClose} aria-label={t("modal.closeAria")}>
            {t("modal.close")}
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
