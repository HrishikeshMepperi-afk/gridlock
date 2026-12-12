import type { EntityImpactClassification } from '../../../types/simulation.js';
import { isFiniteNumber } from './percentage-change.calculator.js';

export const IMPACT_THRESHOLDS = {
  negligibleSpeedPct: 2.0,
  negligibleCongestionDelta: 0.03,
  negligibleTravelTimePct: 2.0,
  redistributionFlowPct: 10.0,
  unintendedCongestionDelta: 0.06,
  unintendedCongestionFloor: 0.65,
  junctionDelayNegligiblePct: 3.0,
  junctionApproachCongestionDelta: 0.04,
} as const;

export function detectTrafficRedistribution(
  isInterventionTarget: boolean,
  volumeDeltaPct: number | null,
  pcuDeltaPct: number | null
): boolean {
  if (isInterventionTarget) return false;
  const volShift = isFiniteNumber(volumeDeltaPct) ? Math.abs(volumeDeltaPct) : 0;
  const pcuShift = isFiniteNumber(pcuDeltaPct) ? Math.abs(pcuDeltaPct) : 0;
  return Math.max(volShift, pcuShift) >= IMPACT_THRESHOLDS.redistributionFlowPct;
}

export function detectUnintendedCongestion(
  isInterventionTarget: boolean,
  baselineCongestion: number | null,
  proposedCongestion: number | null
): boolean {
  if (isInterventionTarget) return false;
  if (!isFiniteNumber(baselineCongestion) || !isFiniteNumber(proposedCongestion)) {
    return false;
  }
  const delta = proposedCongestion - baselineCongestion;
  return (
    delta >= IMPACT_THRESHOLDS.unintendedCongestionDelta &&
    proposedCongestion >= IMPACT_THRESHOLDS.unintendedCongestionFloor
  );
}

export interface RoadClassificationInput {
  isClosedInProposed: boolean;
  speedDeltaPct: number | null;
  travelTimeDeltaPct: number | null;
  congestionDelta: number | null;
  volumeDeltaPct: number | null;
  isInterventionTarget: boolean;
}

export function classifyRoadImpact(input: RoadClassificationInput): {
  classification: EntityImpactClassification;
  impactType: 'positive' | 'negative' | 'mixed' | 'neutral';
} {
  if (input.isClosedInProposed) {
    return {
      classification: 'mixed',
      impactType: 'mixed',
    };
  }

  const speedImproved =
    isFiniteNumber(input.speedDeltaPct) &&
    input.speedDeltaPct >= IMPACT_THRESHOLDS.negligibleSpeedPct;
  const speedDeteriorated =
    isFiniteNumber(input.speedDeltaPct) &&
    input.speedDeltaPct <= -IMPACT_THRESHOLDS.negligibleSpeedPct;

  const ttImproved =
    isFiniteNumber(input.travelTimeDeltaPct) &&
    input.travelTimeDeltaPct <= -IMPACT_THRESHOLDS.negligibleTravelTimePct;
  const ttDeteriorated =
    isFiniteNumber(input.travelTimeDeltaPct) &&
    input.travelTimeDeltaPct >= IMPACT_THRESHOLDS.negligibleTravelTimePct;

  const congImproved =
    isFiniteNumber(input.congestionDelta) &&
    input.congestionDelta <= -IMPACT_THRESHOLDS.negligibleCongestionDelta;
  const congDeteriorated =
    isFiniteNumber(input.congestionDelta) &&
    input.congestionDelta >= IMPACT_THRESHOLDS.negligibleCongestionDelta;

  const positiveSignals = [speedImproved, ttImproved, congImproved].filter(Boolean).length;
  const negativeSignals = [speedDeteriorated, ttDeteriorated, congDeteriorated].filter(Boolean).length;

  if (positiveSignals > 0 && negativeSignals > 0) {
    return { classification: 'mixed', impactType: 'mixed' };
  }
  if (positiveSignals > 0) {
    return { classification: 'improved', impactType: 'positive' };
  }
  if (negativeSignals > 0) {
    return { classification: 'deteriorated', impactType: 'negative' };
  }
  return { classification: 'negligible', impactType: 'neutral' };
}
