import { PublishCommand, type SNSClient } from "@aws-sdk/client-sns";
import type {
  AlertDispatchPayload,
  NotificationAdapter,
  NotificationDispatchResult
} from "./notificationAdapter.js";

export interface SnsNotificationAdapterOptions {
  readonly topicArn: string;
  readonly client: Pick<SNSClient, "send">;
}

/**
 * AWS SNS notification adapter for state-transition alerts.
 * All published payloads are explicitly tagged `[DEMO_SIMULATED]` so simulated
 * telemetry is never mistaken for live railway alerts.
 */
export class SnsNotificationAdapter implements NotificationAdapter {
  private readonly topicArn: string;
  private readonly client: Pick<SNSClient, "send">;

  constructor(options: SnsNotificationAdapterOptions) {
    if (!options.topicArn || options.topicArn.trim().length === 0) {
      throw new Error("SnsNotificationAdapter requires a non-empty topicArn.");
    }
    this.topicArn = options.topicArn;
    this.client = options.client;
  }

  async dispatch(payload: AlertDispatchPayload): Promise<NotificationDispatchResult> {
    const { alert, recipientEmail } = payload;
    const rawSubject = `[DEMO_SIMULATED] Fog Mode ${alert.transitionType}: ${alert.currentState}`;
    const subject = rawSubject.slice(0, 100);

    const lines = [
      "Fog Mode Connection-Risk Alert (DEMO_SIMULATED — illustrative simulated telemetry, not live railway operations)",
      "",
      `Trip ID: ${alert.tripId}`,
      `Transition: ${alert.previousState} -> ${alert.currentState} (${alert.transitionType})`,
      `Summary: ${alert.summary}`,
      `Idempotency Key: ${alert.idempotencyKey}`,
      `Timestamp (UTC): ${alert.createdAt}`,
      ...(recipientEmail ? [`Intended Contact (DEMO): ${recipientEmail}`] : [])
    ];

    try {
      const response = await this.client.send(
        new PublishCommand({
          TopicArn: this.topicArn,
          Subject: subject,
          Message: lines.join("\n"),
          MessageAttributes: {
            dataSourceMode: {
              DataType: "String",
              StringValue: "DEMO_SIMULATED"
            },
            transitionType: {
              DataType: "String",
              StringValue: alert.transitionType
            },
            currentState: {
              DataType: "String",
              StringValue: alert.currentState
            }
          }
        })
      );

      const messageId = response.MessageId ?? "unknown";
      return {
        status: "PUBLISHED_SNS",
        detail: `Published [DEMO_SIMULATED] alert to SNS topic (MessageId: ${messageId}).`
      };
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Unknown SNS error";
      return {
        status: "FAILED_SNS",
        detail: `Failed to publish [DEMO_SIMULATED] alert to SNS topic: ${reason}`
      };
    }
  }
}
