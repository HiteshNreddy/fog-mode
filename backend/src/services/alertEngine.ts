import { randomUUID } from "node:crypto";
import type {
  AlertEventRecord,
  AlertTransitionType,
  RiskState
} from "@fog-mode/shared";
import type { NotificationAdapter } from "../providers/notificationAdapter.js";
import type { AlertRepository } from "../repositories/alertRepository.js";

export interface EvaluateTransitionInput {
  readonly tripId: string;
  readonly stateEpoch: number;
  readonly previousState: RiskState;
  readonly currentState: RiskState;
  readonly summary: string;
  readonly recipientEmail?: string;
  readonly timestamp: string;
}

export interface EvaluateTransitionOutput {
  readonly transitionDetected: boolean;
  readonly alertEmitted: AlertEventRecord | null;
  readonly deduplicated: boolean;
}

export function resolveTransitionType(
  previousState: RiskState,
  currentState: RiskState
): AlertTransitionType {
  if (currentState === "MISSED") {
    return "ESCALATION_TO_MISSED";
  }
  if (previousState === "SAFE" && currentState === "AT_RISK") {
    return "ESCALATION_TO_AT_RISK";
  }
  if (currentState === "SAFE") {
    return "RECOVERY_TO_SAFE";
  }
  return "RECOVERY_TO_AT_RISK";
}

export function buildAlertIdempotencyKey(params: {
  readonly tripId: string;
  readonly stateEpoch: number;
  readonly previousState: RiskState;
  readonly currentState: RiskState;
}): string {
  return `trip:${params.tripId}:epoch:${params.stateEpoch}:${params.previousState}->${params.currentState}`;
}

export class AlertEngine {
  constructor(
    private readonly alertRepository: AlertRepository,
    private readonly notificationAdapter: NotificationAdapter
  ) {}

  async evaluateTransition(input: EvaluateTransitionInput): Promise<EvaluateTransitionOutput> {
    if (input.previousState === input.currentState) {
      return {
        transitionDetected: false,
        alertEmitted: null,
        deduplicated: false
      };
    }

    const transitionType = resolveTransitionType(input.previousState, input.currentState);
    const idempotencyKey = buildAlertIdempotencyKey({
      tripId: input.tripId,
      stateEpoch: input.stateEpoch,
      previousState: input.previousState,
      currentState: input.currentState
    });

    const candidateRecord: AlertEventRecord = {
      alertId: `alt_${randomUUID().slice(0, 8)}`,
      tripId: input.tripId,
      idempotencyKey,
      previousState: input.previousState,
      currentState: input.currentState,
      transitionType,
      summary: `[DEMO_SIMULATED] ${input.previousState} -> ${input.currentState}: ${input.summary}`,
      notificationStatus: "RECORDED_LOCAL",
      notificationDetail: input.recipientEmail
        ? `Alert event recorded locally for ${input.recipientEmail} (email delivery not enabled in local mode).`
        : "Alert event recorded locally (email delivery not enabled in local mode).",
      dataSourceMode: "DEMO_SIMULATED",
      createdAt: input.timestamp
    };

    const { recorded, record } = await this.alertRepository.recordTransitionIfNew(candidateRecord);
    if (!recorded) {
      return {
        transitionDetected: true,
        alertEmitted: null,
        deduplicated: true
      };
    }

    const dispatchResult = await this.notificationAdapter.dispatch({
      alert: record,
      ...(input.recipientEmail !== undefined ? { recipientEmail: input.recipientEmail } : {})
    });

    if (
      (dispatchResult.status !== record.notificationStatus ||
        dispatchResult.detail !== record.notificationDetail) &&
      typeof this.alertRepository.updateDispatchStatus === "function"
    ) {
      await this.alertRepository.updateDispatchStatus(
        record.idempotencyKey,
        dispatchResult.status,
        dispatchResult.detail
      );
    }

    const finalRecord: AlertEventRecord = {
      ...record,
      notificationStatus: dispatchResult.status,
      notificationDetail: dispatchResult.detail
    };

    return {
      transitionDetected: true,
      alertEmitted: finalRecord,
      deduplicated: false
    };
  }
}
