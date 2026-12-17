import { useId, type InputHTMLAttributes, type SelectHTMLAttributes } from "react";
import { cn } from "../lib/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly label: string;
  readonly hint?: string;
  readonly error?: string;
}

export function Input({
  label,
  hint,
  error,
  id,
  className,
  ...rest
}: InputProps): React.JSX.Element {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="fm-field">
      <label className="fm-field__label" htmlFor={fieldId}>
        {label}
      </label>
      <input
        id={fieldId}
        className={cn("fm-field__control", className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      />
      {hint ? (
        <p id={hintId} className="fm-field__hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="fm-field__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export interface SelectOption {
  readonly value: string;
  readonly label: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  readonly label: string;
  readonly options: readonly SelectOption[];
  readonly hint?: string;
  readonly error?: string;
}

export function Select({
  label,
  options,
  hint,
  error,
  id,
  className,
  ...rest
}: SelectProps): React.JSX.Element {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="fm-field">
      <label className="fm-field__label" htmlFor={fieldId}>
        {label}
      </label>
      <select
        id={fieldId}
        className={cn("fm-field__control", className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint ? (
        <p id={hintId} className="fm-field__hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="fm-field__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
