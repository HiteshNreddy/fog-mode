import { useCallback, useEffect, useId, useRef, useState } from "react";
import { getPrefersReducedMotion } from "../lib/motion";

export interface DropdownOption {
  readonly id: string;
  readonly label: string;
  readonly tag?: string;
}

export interface DropdownProps {
  readonly label: string;
  readonly options: readonly DropdownOption[];
  readonly selectedId?: string;
  readonly onSelect: (id: string) => void;
}

export function Dropdown({
  label,
  options,
  selectedId,
  onSelect
}: DropdownProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const menuId = useId();

  const closeMenu = useCallback(() => {
    if (getPrefersReducedMotion()) {
      setOpen(false);
      return;
    }
    setClosing(true);
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, 100);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        closeMenu();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, closeMenu]);

  const activeOption = options.find((opt) => opt.id === selectedId);

  return (
    <div ref={rootRef} className="fm-dropdown">
      <button
        type="button"
        className="fm-btn fm-btn--secondary fm-btn--sm"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          if (open) {
            closeMenu();
          } else {
            setClosing(false);
            setOpen(true);
          }
        }}
      >
        <span>{activeOption ? activeOption.label : label}</span>
        <span aria-hidden="true">▾</span>
      </button>

      {open ? (
        <div
          id={menuId}
          role="menu"
          className="fm-dropdown__menu"
          data-closing={closing ? "true" : "false"}
        >
          {options.map((opt, idx) => (
            <button
              key={opt.id}
              type="button"
              role="menuitem"
              className="fm-dropdown__item"
              style={{ "--fm-stagger": idx } as React.CSSProperties}
              onClick={() => {
                onSelect(opt.id);
                closeMenu();
              }}
            >
              <span>{opt.label}</span>
              {opt.tag ? <span className="fm-tag-badge">{opt.tag}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
