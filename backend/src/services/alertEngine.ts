import { randomUUID } from "node:crypto";
import type {
  AlertEventRecord,
  AlertTransitionType,
  DataMode,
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
  readonly dataSourceMode?: DataMode;
  readonly timestamp: string;
}

export interface RecordTransitionOutput {
  readonly transitionDetected: boolean;
  readonly record: AlertEventRecord | null;
  readonly deduplicated: boolean;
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

  async recordTransition(input: EvaluateTransitionInput): Promise<RecordTransitionOutput> {
    if (input.previousState === input.currentState) {
      return {
        transitionDetected: false,
        record: null,
        deduplicated: false
      };
    }

    const dataSourceMode: DataMode = input.dataSourceMode ?? "DEMO_SIMULATED";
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
      summary: `[${dataSourceMode}] ${input.previousState} -> ${input.currentState}: ${input.summary}`,
      notificationStatus: "RECORDED_LOCAL",
      notificationDetail: input.recipientEmail
        ? `Alert event recorded locally for ${input.recipientEmail} (email delivery not enabled in local mode).`
        : "Alert event recorded locally (email delivery not enabled in local mode).",
      dataSourceMode,
      dispatched: false,
      createdAt: input.timestamp
    };

    const { recorded, record } = await this.alertRepository.recordTransitionIfNew(candidateRecord);
    if (!recorded) {
      // Preserve deduplicated: true for concurrent callers; expose the record only
      // when undispatched so TripService can recover an orphan after winning save().
      return {
        transitionDetected: true,
        record: record.dispatched === false ? record : null,
        deduplicated: true
      };
    }

    return {
      transitionDetected: true,
      record,
      deduplicated: false
    };
  }

  async dispatchRecordedTransition(
    record: AlertEventRecord,
    recipientEmail?: string
  ): Promise<AlertEventRecord> {
    const dispatchResult = await this.notificationAdapter.dispatch({
      alert: record,
      ...(recipientEmail !== undefined ? { recipientEmail } : {})
    });

    if (
      (dispatchResult.status !== record.notificationStatus ||
        dispatchResult.detail !== record.notificationDetail ||
        record.dispatched === false) &&
      typeof this.alertRepository.updateDispatchStatus === "function"
    ) {
      await this.alertRepository.updateDispatchStatus(
        record.idempotencyKey,
        dispatchResult.status,
        dispatchResult.detail
      );
    }

    return {
      ...record,
      notificationStatus: dispatchResult.status,
      notificationDetail: dispatchResult.detail,
      dispatched: true
    };
  }

  async evaluateTransition(input: EvaluateTransitionInput): Promise<EvaluateTransitionOutput> {
    const recorded = await this.recordTransition(input);
    if (!recorded.transitionDetected || recorded.deduplicated || recorded.record === null) {
      return {
        transitionDetected: recorded.transitionDetected,
        alertEmitted: null,
        deduplicated: recorded.deduplicated
      };
    }

    const finalRecord = await this.dispatchRecordedTransition(
      recorded.record,
      input.recipientEmail
    );

    return {
      transitionDetected: true,
      alertEmitted: finalRecord,
      deduplicated: false
    };
  }
}
