import { Button } from "./Button";

export interface LoadingStateProps {
  readonly label?: string;
}

export function LoadingState({
  label = "Evaluating simulated connection data..."
}: LoadingStateProps): React.JSX.Element {
  return (
    <div
      className="fm-state-box"
      role="status"
      aria-busy="true"
      aria-label={label}
    >
      <div className="fm-skeleton-stack">
        <div className="fm-skeleton-line fm-skeleton-line--title" />
        <div className="fm-skeleton-line" />
        <div className="fm-skeleton-line fm-skeleton-line--short" />
      </div>
    </div>
  );
}

export interface EmptyStateProps {
  readonly title: string;
  readonly description: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction
}: EmptyStateProps): React.JSX.Element {
  return (
    <div className="fm-state-box fm-state-box--empty">
      <p className="fm-state-box__title">{title}</p>
      <p className="fm-state-box__body">{description}</p>
      {actionLabel && onAction ? (
        <div className="fm-state-box__action">
          <Button variant="secondary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export interface ErrorStateProps {
  readonly title: string;
  readonly message: string;
  readonly retryLabel?: string;
  readonly retrying?: boolean;
  readonly onRetry?: () => void;
}

export function ErrorState({
  title,
  message,
  retryLabel = "Try again",
  retrying = false,
  onRetry
}: ErrorStateProps): React.JSX.Element {
  return (
    <div className="fm-state-box fm-state-box--error fm-tab-panel" role="alert">
      <p className="fm-state-box__title">{title}</p>
      <p className="fm-state-box__body">{message}</p>
      {onRetry ? (
        <div className="fm-state-box__action">
          <Button variant="destructive" size="sm" loading={retrying} onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
