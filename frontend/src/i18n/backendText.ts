import type {
  AlertEventRecord,
  DataSourceMetadata,
  EvaluateJourneyResponse,
  NextServiceRecommendation,
  RiskReason,
  ScenarioPreset
} from "@fog-mode/shared";
import { translate, type LocaleCode } from "./index";

export function localizeDataSourceLabel(
  dataSource: Pick<DataSourceMetadata, "mode" | "label">,
  locale: LocaleCode
): string {
  if (dataSource.mode === "LIVE_RAILKIT") {
    return translate(locale, "dataMode.LIVE_RAILKIT");
  }
  if (dataSource.mode === "LIVE") {
    return translate(locale, "dataMode.LIVE");
  }
  return translate(locale, "dataMode.DEMO_SIMULATED");
}

export function localizeEvaluationSummary(
  evaluation: EvaluateJourneyResponse,
  locale: LocaleCode
): string {
  const { state, margins, dataSource } = evaluation;
  if (state === "SAFE") {
    return translate(locale, "risk.summary.SAFE", { worstCase: margins.worstCaseSlackMin });
  }
  if (state === "MISSED") {
    return translate(locale, "risk.summary.MISSED", { slack: margins.slackMin });
  }
  return dataSource.isStale
    ? translate(locale, "risk.summary.AT_RISK_stale", { worstCase: margins.worstCaseSlackMin })
    : translate(locale, "risk.summary.AT_RISK_narrow", { worstCase: margins.worstCaseSlackMin });
}

export function localizeRiskReason(
  reason: RiskReason,
  evaluation: EvaluateJourneyResponse,
  delayMin: number,
  locale: LocaleCode
): { readonly title: string; readonly detail: string } {
  const { margins, dataSource, state } = evaluation;
  const relation = translate(locale, `risk.platformRelation.${margins.platformRelation}` as const);
  switch (reason.code) {
    case "TRANSFER_REQUIREMENT":
      return {
        title: translate(locale, "risk.reasons.TRANSFER_REQUIREMENT.title"),
        detail: translate(locale, "risk.reasons.TRANSFER_REQUIREMENT.detail", {
          transferNeeded: margins.transferNeededMin,
          userBuffer: margins.userBufferMin,
          platformBuffer: margins.platformBufferMin,
          relation
        })
      };
    case "LEG1_DELAY":
      return {
        title: translate(locale, "risk.reasons.LEG1_DELAY.title"),
        detail:
          delayMin === 0
            ? translate(locale, "risk.reasons.LEG1_DELAY.detailZero")
            : translate(locale, "risk.reasons.LEG1_DELAY.detailDelayed", { delay: delayMin })
      };
    case "DATA_UNCERTAINTY":
      return {
        title: dataSource.isStale
          ? translate(locale, "risk.reasons.DATA_UNCERTAINTY.titleStale")
          : translate(locale, "risk.reasons.DATA_UNCERTAINTY.titleFresh"),
        detail: dataSource.isStale
          ? translate(locale, "risk.reasons.DATA_UNCERTAINTY.detailStale", {
              age: margins.dataAgeMin,
              uncertainty: margins.uncertaintyMin
            })
          : translate(locale, "risk.reasons.DATA_UNCERTAINTY.detailFresh", {
              age: margins.dataAgeMin,
              uncertainty: margins.uncertaintyMin
            })
      };
    case "MISSED_CONNECTION":
      return {
        title: translate(locale, "risk.reasons.MISSED_CONNECTION.title"),
        detail: translate(locale, "risk.reasons.MISSED_CONNECTION.detail", {
          slack: margins.slackMin,
          bestCase: margins.bestCaseSlackMin
        })
      };
    case "CONNECTION_SLACK":
      return state === "SAFE"
        ? {
            title: translate(locale, "risk.reasons.CONNECTION_SLACK.titleSafe"),
            detail: translate(locale, "risk.reasons.CONNECTION_SLACK.detailSafe", {
              slack: margins.slackMin,
              worstCase: margins.worstCaseSlackMin
            })
          }
        : {
            title: translate(locale, "risk.reasons.CONNECTION_SLACK.titleAtRisk"),
            detail: translate(locale, "risk.reasons.CONNECTION_SLACK.detailAtRisk", {
              slack: margins.slackMin,
              worstCase: margins.worstCaseSlackMin,
              uncertainty: margins.uncertaintyMin
            })
          };
  }
}

export function localizeNextServiceReason(
  recommendation: NextServiceRecommendation,
  uncertaintyMin: number,
  locale: LocaleCode
): string {
  return recommendation.isTentativeDueToStaleData
    ? translate(locale, "fallback.reasonTentative", {
        slack: recommendation.slackMin,
        uncertainty: uncertaintyMin
      })
    : translate(locale, "fallback.reasonFresh", {
        slack: recommendation.slackMin,
        transfer: recommendation.transferNeededMin
      });
}

export function localizeScenario(
  scenario: ScenarioPreset,
  locale: LocaleCode
): { readonly title: string; readonly description: string } {
  const titleKey = `scenarios.${scenario.id}.title`;
  const descKey = `scenarios.${scenario.id}.description`;
  const title = translate(locale, titleKey);
  const description = translate(locale, descKey);
  return {
    title: title || scenario.title,
    description: description || scenario.description
  };
}

export function localizeAlertSummary(alert: AlertEventRecord, locale: LocaleCode): string {
  const prevLabel = translate(locale, `risk.state.${alert.previousState}` as const);
  const currLabel = translate(locale, `risk.state.${alert.currentState}` as const);
  const transitionLabel = translate(locale, `alerts.transition.${alert.transitionType}` as const);
  const modeLabel =
    alert.dataSourceMode === "LIVE_RAILKIT"
      ? translate(locale, "dataMode.LIVE_RAILKIT")
      : alert.dataSourceMode === "LIVE"
        ? translate(locale, "dataMode.LIVE")
        : translate(locale, "risk.state.NEUTRAL");
  return `${modeLabel} · ${prevLabel} → ${currLabel} (${transitionLabel})`;
}

export function localizeApiErrorMessage(
  code: string,
  fallbackMessage: string,
  locale: LocaleCode
): string {
  const mapped = translate(locale, `errors.${code}`);
  return mapped || fallbackMessage;
}
