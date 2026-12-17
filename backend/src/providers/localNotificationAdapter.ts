import type {
  AlertDispatchPayload,
  NotificationAdapter,
  NotificationDispatchResult
} from "./notificationAdapter.js";

export interface RecordedLocalNotification {
  readonly alertId: string;
  readonly tripId: string;
  readonly idempotencyKey: string;
  readonly recipientEmail?: string;
  readonly recordedAt: string;
  readonly status: "RECORDED_LOCAL";
  readonly detail: string;
}

/**
 * Local notification adapter for Milestone 3.
 * Records alert events locally without claiming email delivery (SNS is deferred to Milestone 6).
 */
export class LocalNotificationAdapter implements NotificationAdapter {
  private readonly dispatched: RecordedLocalNotification[] = [];

  async dispatch(payload: AlertDispatchPayload): Promise<NotificationDispatchResult> {
    const detail = payload.recipientEmail
      ? `Alert event recorded locally for ${payload.recipientEmail} (email delivery not enabled in local mode).`
      : "Alert event recorded locally (email delivery not enabled in local mode).";

    const entry: RecordedLocalNotification = {
      alertId: payload.alert.alertId,
      tripId: payload.alert.tripId,
      idempotencyKey: payload.alert.idempotencyKey,
      ...(payload.recipientEmail !== undefined ? { recipientEmail: payload.recipientEmail } : {}),
      recordedAt: payload.alert.createdAt,
      status: "RECORDED_LOCAL",
      detail
    };

    this.dispatched.push(entry);

    return {
      status: "RECORDED_LOCAL",
      detail
    };
  }

  getDispatchedEvents(): readonly RecordedLocalNotification[] {
    return [...this.dispatched];
  }
}
