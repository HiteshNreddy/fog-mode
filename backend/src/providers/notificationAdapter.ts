import type { AlertEventRecord, NotificationStatus } from "@fog-mode/shared";

export interface AlertDispatchPayload {
  readonly alert: AlertEventRecord;
  readonly recipientEmail?: string;
}

export interface NotificationDispatchResult {
  readonly status: NotificationStatus;
  readonly detail: string;
}

export interface NotificationAdapter {
  dispatch(payload: AlertDispatchPayload): Promise<NotificationDispatchResult>;
}
