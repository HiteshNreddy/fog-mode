import { useEffect, useId, useMemo, useRef, useState } from "react";
import stationsData from "../data/stations.json";
import { cn } from "../lib/cn";

export interface StationOption {
  readonly name: string;
  readonly code: string;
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
  readonly disallowedStations?: readonly string[];
  readonly onChange: (stationName: string) => void;
  readonly className?: string;
}

export function StationCombobox({
  label,
  value,
  placeholder = "Search station or code (e.g. SBC)",
  hint,
  error,
  disallowedStations = [],
  onChange,
  className
}: StationComboboxProps): React.JSX.Element {
  const inputId = useId();
  const listboxId = useId();
  const hintId = useId();
  const errorId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);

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

  const { popularMatches, otherMatches, flatOptions } = useMemo(() => {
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
        station.code.toLowerCase().includes(filterText)
      );
    });

    const popular = matches.filter((s) => s.popular);
    const others = matches.filter((s) => !s.popular);
    return {
      popularMatches: popular,
      otherMatches: others,
      flatOptions: [...popular, ...others]
    };
  }, [query, open]);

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
      setDuplicateWarning(`${station.name} is already selected for another stop.`);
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
      setDuplicateWarning(`${nextVal.trim()} is already selected for another stop.`);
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
  const describedBy = [hint ? hintId : null, displayError ? errorId : null]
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
          placeholder={placeholder}
          value={query}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => handleInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        {open ? (
          <div id={listboxId} role="listbox" aria-label={label} className="fm-combobox__menu">
            {flatOptions.length === 0 ? (
              <div className="fm-combobox__empty">
                No matching station — you can still type any station name.
              </div>
            ) : (
              <>
                {popularMatches.length > 0 ? (
                  <div className="fm-combobox__group">
                    <div className="fm-combobox__group-label">Popular on this route</div>
                    {popularMatches.map((station) => {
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
                          <span className="fm-combobox__name">{station.name}</span>
                          <span className="fm-combobox__code">{station.code}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {otherMatches.length > 0 ? (
                  <div className="fm-combobox__group">
                    {popularMatches.length > 0 ? (
                      <div className="fm-combobox__group-label">Other stations</div>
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
                          <span className="fm-combobox__name">{station.name}</span>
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
      {displayError ? (
        <p id={errorId} className="fm-field__error" role="alert">
          {displayError}
        </p>
      ) : null}
    </div>
  );
}
