import { useEffect, useId, useMemo, useRef, useState } from "react";
import stationsData from "../data/stations.json";
import { localizeStationName, useI18n } from "../i18n";
import { cn } from "../lib/cn";

export interface StationOption {
  readonly name: string;
  readonly code: string;
  readonly city?: string;
  readonly state: string;
  readonly lat?: number;
  readonly lng?: number;
  readonly popular?: boolean;
}

const STATIONS: readonly StationOption[] = stationsData;

export interface StationComboboxProps {
  readonly label: string;
  readonly value: string;
  readonly placeholder?: string;
  readonly hint?: string;
  readonly error?: string;
  readonly warning?: string | undefined;
  readonly suggestedCodes?: readonly string[];
  readonly disallowedStations?: readonly string[];
  readonly onChange: (stationName: string) => void;
  readonly className?: string;
}

export function StationCombobox({
  label,
  value,
  placeholder,
  hint,
  error,
  warning,
  suggestedCodes,
  disallowedStations = [],
  onChange,
  className
}: StationComboboxProps): React.JSX.Element {
  const inputId = useId();
  const listboxId = useId();
  const hintId = useId();
  const errorId = useId();
  const warningId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { locale, t } = useI18n();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  const disallowedSet = useMemo(
    () =>
      new Set(
        disallowedStations
          .map((s) => s.trim().toLowerCase())
          .filter((s) => s.length > 0)
      ),
    [disallowedStations]
  );

  const { topMatches, topGroupLabel, otherMatches, flatOptions } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const isExactSelected =
      q.length > 0 && STATIONS.some((s) => s.name.toLowerCase() === q);
    const filterText = isExactSelected && open ? "" : q;

    const matches = STATIONS.filter((station) => {
      if (!filterText) {
        return true;
      }
      return (
        station.name.toLowerCase().includes(filterText) ||
        station.code.toLowerCase().includes(filterText) ||
        (station.city?.toLowerCase().includes(filterText) ?? false) ||
        station.state.toLowerCase().includes(filterText)
      );
    });

    if (suggestedCodes && suggestedCodes.length > 0) {
      const orderMap = new Map<string, number>();
      suggestedCodes.forEach((code, idx) => orderMap.set(code.toUpperCase(), idx));
      const suggested = matches
        .filter((s) => orderMap.has(s.code.toUpperCase()))
        .sort(
          (a, b) =>
            (orderMap.get(a.code.toUpperCase()) ?? 999) -
            (orderMap.get(b.code.toUpperCase()) ?? 999)
        );
      const others = matches.filter((s) => !orderMap.has(s.code.toUpperCase()));
      return {
        topMatches: suggested,
        topGroupLabel: t("planner.suggestedStations"),
        otherMatches: others,
        flatOptions: [...suggested, ...others]
      };
    }

    const popular = matches.filter((s) => s.popular);
    const others = matches.filter((s) => !s.popular);
    return {
      topMatches: popular,
      topGroupLabel: t("planner.popularStations"),
      otherMatches: others,
      flatOptions: [...popular, ...others]
    };
  }, [query, open, suggestedCodes, t]);

  useEffect(() => {
    if (highlightedIndex >= flatOptions.length) {
      setHighlightedIndex(0);
    }
  }, [flatOptions.length, highlightedIndex]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const selectStation = (station: StationOption) => {
    if (disallowedSet.has(station.name.toLowerCase())) {
      setDuplicateWarning(
        t("planner.duplicateStation", { station: localizeStationName(station.name, locale) })
      );
      return;
    }
    setDuplicateWarning(null);
    setQuery(station.name);
    onChange(station.name);
    setOpen(false);
  };

  const handleInputChange = (nextVal: string) => {
    setQuery(nextVal);
    setOpen(true);
    setHighlightedIndex(0);
    const trimmedLower = nextVal.trim().toLowerCase();
    if (trimmedLower && disallowedSet.has(trimmedLower)) {
      setDuplicateWarning(t("planner.duplicateStation", { station: nextVal.trim() }));
      return;
    }
    setDuplicateWarning(null);
    onChange(nextVal);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlightedIndex(0);
      } else if (flatOptions.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % flatOptions.length);
      }
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlightedIndex(Math.max(0, flatOptions.length - 1));
      } else if (flatOptions.length > 0) {
        setHighlightedIndex((prev) => (prev - 1 + flatOptions.length) % flatOptions.length);
      }
      return;
    }
    if (event.key === "Enter" && open && flatOptions.length > 0) {
      const option = flatOptions[highlightedIndex];
      if (option) {
        event.preventDefault();
        selectStation(option);
      }
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  };

  const displayError = duplicateWarning ?? error;
  const describedBy = [
    hint ? hintId : null,
    warning && !displayError ? warningId : null,
    displayError ? errorId : null
  ]
    .filter(Boolean)
    .join(" ");
  const activeDescendantId =
    open && flatOptions[highlightedIndex]
      ? `${listboxId}-opt-${flatOptions[highlightedIndex]!.code}`
      : undefined;

  let optionRunningIndex = -1;

  return (
    <div ref={rootRef} className={cn("fm-field fm-combobox", className)}>
      <label className="fm-field__label" htmlFor={inputId}>
        {label}
      </label>
      <div className="fm-combobox__control-wrap">
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={activeDescendantId}
          aria-invalid={displayError ? "true" : undefined}
          aria-describedby={describedBy || undefined}
          className="fm-field__control fm-combobox__input"
          placeholder={placeholder ?? t("planner.stationPlaceholder")}
          value={query}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => handleInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        {open ? (
          <div id={listboxId} role="listbox" aria-label={label} className="fm-combobox__menu">
            {flatOptions.length === 0 ? (
              <div className="fm-combobox__empty">{t("planner.noMatchingStation")}</div>
            ) : (
              <>
                {topMatches.length > 0 ? (
                  <div className="fm-combobox__group">
                    <div className="fm-combobox__group-label">{topGroupLabel}</div>
                    {topMatches.map((station) => {
                      optionRunningIndex += 1;
                      const idx = optionRunningIndex;
                      const isDisabled = disallowedSet.has(station.name.toLowerCase());
                      const isHighlighted = idx === highlightedIndex;
                      return (
                        <button
                          key={station.code}
                          id={`${listboxId}-opt-${station.code}`}
                          type="button"
                          role="option"
                          aria-selected={station.name.toLowerCase() === value.trim().toLowerCase()}
                          aria-disabled={isDisabled}
                          className={cn(
                            "fm-combobox__option",
                            isHighlighted && "fm-combobox__option--active",
                            isDisabled && "fm-combobox__option--disabled"
                          )}
                          onMouseEnter={() => setHighlightedIndex(idx)}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            selectStation(station);
                          }}
                        >
                          <span className="fm-combobox__name">
                            {localizeStationName(station.name, locale)}
                          </span>
                          <span className="fm-combobox__code">{station.code}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {otherMatches.length > 0 ? (
                  <div className="fm-combobox__group">
                    {topMatches.length > 0 ? (
                      <div className="fm-combobox__group-label">{t("planner.otherStations")}</div>
                    ) : null}
                    {otherMatches.map((station) => {
                      optionRunningIndex += 1;
                      const idx = optionRunningIndex;
                      const isDisabled = disallowedSet.has(station.name.toLowerCase());
                      const isHighlighted = idx === highlightedIndex;
                      return (
                        <button
                          key={station.code}
                          id={`${listboxId}-opt-${station.code}`}
                          type="button"
                          role="option"
                          aria-selected={station.name.toLowerCase() === value.trim().toLowerCase()}
                          aria-disabled={isDisabled}
                          className={cn(
                            "fm-combobox__option",
                            isHighlighted && "fm-combobox__option--active",
                            isDisabled && "fm-combobox__option--disabled"
                          )}
                          onMouseEnter={() => setHighlightedIndex(idx)}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            selectStation(station);
                          }}
                        >
                          <span className="fm-combobox__name">
                            {localizeStationName(station.name, locale)}
                          </span>
                          <span className="fm-combobox__code">{station.code}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </div>

      {hint && !displayError ? (
        <p id={hintId} className="fm-field__hint">
          {hint}
        </p>
      ) : null}
      {warning && !displayError ? (
        <p id={warningId} className="fm-field__warning" role="status">
          {warning}
        </p>
      ) : null}
      {displayError ? (
        <p id={errorId} className="fm-field__error" role="alert">
          {displayError}
        </p>
      ) : null}
    </div>
  );
}