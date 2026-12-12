import type { Intersection, TrafficFlow } from '../../../types/network.js';
import type {
  EntityImpactClassification,
  Intervention,
  JunctionBottleneckStatus,
  JunctionImpact,
} from '../../../types/simulation.js';
import { IMPACT_THRESHOLDS } from '../calculators/congestion.calculator.js';
import {
  computeAbsoluteChange,
  computePercentageChange,
  roundTo,
} from '../calculators/percentage-change.calculator.js';

export interface JunctionImpactAnalysisInput {
  intersections: readonly Intersection[];
  baselineFlows: Readonly<Record<string, TrafficFlow>>;
  proposedFlows: Readonly<Record<string, TrafficFlow>>;
  interventions: readonly Intervention[];
}

function meanApproachCongestion(
  roadIds: readonly string[],
  flows: Readonly<Record<string, TrafficFlow>>
): number | null {
  const scores: number[] = [];
  for (const rId of roadIds) {
    const f = flows[rId];
    if (f && f.congestionLevel !== 'closed' && Number.isFinite(f.congestionScore)) {
      scores.push(f.congestionScore);
    }
  }
  if (scores.length === 0) return null;
  const sum = scores.reduce((acc, s) => acc + s, 0);
  return roundTo(sum / scores.length, 3);
}

/**
 * Compares junction performance between baseline and proposed simulation runs.
 *
 * IMPORTANT: The current static Frank-Wolfe simulation engine outputs road-level
 * TrafficFlow records and does not emit per-junction simulated queue lengths or
 * spillback lengths. Rather than fabricating queue/spillback numbers, this service:
 * 1. Derives connected-approach congestion changes directly from simulated roadFlows.
 * 2. Estimates proposed junction delay from baseline intersection delay scaled by
 *    connected-approach congestion change and any applied signal/junction intervention
 *    (explicitly tagged dataSource = 'approach_flow_derived').
 * 3. Marks simulated queue length and spillback risk as unavailable (null / false).
 */
export function computeJunctionImpacts(
  input: JunctionImpactAnalysisInput
): JunctionImpact[] {
  const interventionsByJunction = new Map<string, Intervention[]>();
  for (const item of input.interventions) {
    if (item.enabled && item.intersectionId) {
      const list = interventionsByJunction.get(item.intersectionId) ?? [];
      list.push(item);
      interventionsByJunction.set(item.intersectionId, list);
    }
  }

  const results: JunctionImpact[] = [];

  for (const junction of input.intersections) {
    const baseApproach = meanApproachCongestion(
      junction.connectedRoadIds,
      input.baselineFlows
    );
    const propApproach = meanApproachCongestion(
      junction.connectedRoadIds,
      input.proposedFlows
    );
    const junctionInterventions = interventionsByJunction.get(junction.id) ?? [];

    const baselineDelaySec = Number.isFinite(junction.avgDelaySec)
      ? roundTo(junction.avgDelaySec, 1)
      : null;

    // If neither approach flows nor interventions exist for this junction, report unavailable
    if (
      baseApproach === null &&
      propApproach === null &&
      junctionInterventions.length === 0
    ) {
      results.push({
        intersectionId: junction.id,
        intersectionName: junction.name,
        locality: junction.locality,
        junctionType: junction.junctionType,
        connectedRoadIds: junction.connectedRoadIds,
        dataSource: 'unavailable',
        baselineDelaySec,
        modifiedDelaySec: null,
        delayDeltaSec: null,
        delayDeltaPct: null,
        baselineApproachCongestion: null,
        proposedApproachCongestion: null,
        approachCongestionDelta: null,
        approachCongestionDeltaPct: null,
        baselineQueueMeters: null,
        modifiedQueueMeters: null,
        queueMetricAvailable: false,
        spillbackAvailable: false,
        spillbackRisk: 'unavailable',
        pedestrianWaitDeltaPct: null,
        bottleneckStatus: 'unavailable',
        classification: 'unmatched',
        impactType: 'neutral',
        reason: `No simulated connected-approach flows were available for ${junction.name}.`,
        dataNote:
          'Per-junction dynamic delay, queue length, and spillback are not directly emitted by the current static simulation engine.',
      });
      continue;
    }

    const approachDelta = computeAbsoluteChange(baseApproach, propApproach, 3);
    const approachDeltaPct = computePercentageChange(baseApproach, propApproach, 2);

    // Derive transparent proposed delay factor from connected-approach congestion ratio
    // and any direct signal_timing / junction_redesign intervention.
    let signalMultiplier = 1;
    for (const item of junctionInterventions) {
      if (item.type === 'junction_redesign') {
        signalMultiplier *= 0.8;
      } else if (item.type === 'signal_timing') {
        signalMultiplier *= 0.88;
      }
    }

    let flowMultiplier = 1;
    if (baseApproach !== null && propApproach !== null && baseApproach > 0) {
      // Dampened non-linear delay response bounded to [0.5, 2.0] to avoid uncalibrated extremes
      const ratio = propApproach / baseApproach;
      flowMultiplier = Math.max(0.5, Math.min(2.0, Math.pow(ratio, 1.35)));
    }

    const modifiedDelaySec =
      baselineDelaySec !== null
        ? roundTo(baselineDelaySec * flowMultiplier * signalMultiplier, 1)
        : null;

    const delayDeltaSec = computeAbsoluteChange(baselineDelaySec, modifiedDelaySec, 1);
    const delayDeltaPct = computePercentageChange(baselineDelaySec, modifiedDelaySec, 2);

    let bottleneckStatus: JunctionBottleneckStatus = 'stable';
    let classification: EntityImpactClassification = 'negligible';
    let impactType: JunctionImpact['impactType'] = 'neutral';

    const approachWorse =
      approachDelta !== null &&
      approachDelta >= IMPACT_THRESHOLDS.junctionApproachCongestionDelta;
    const approachBetter =
      approachDelta !== null &&
      approachDelta <= -IMPACT_THRESHOLDS.junctionApproachCongestionDelta;
    const delayWorse =
      delayDeltaPct !== null &&
      delayDeltaPct >= IMPACT_THRESHOLDS.junctionDelayNegligiblePct;
    const delayBetter =
      delayDeltaPct !== null &&
      delayDeltaPct <= -IMPACT_THRESHOLDS.junctionDelayNegligiblePct;

    if (
      (propApproach !== null && propApproach >= 0.85 && (approachWorse || delayWorse)) ||
      (delayDeltaPct !== null && delayDeltaPct >= 15)
    ) {
      bottleneckStatus = 'new_bottleneck';
      classification = 'deteriorated';
      impactType = 'negative';
    } else if (delayWorse || approachWorse) {
      bottleneckStatus = 'increased_delay';
      classification = 'deteriorated';
      impactType = 'negative';
    } else if (delayBetter && approachBetter) {
      bottleneckStatus = 'improved_flow';
      classification = 'improved';
      impactType = 'positive';
    } else if (delayBetter || approachBetter) {
      bottleneckStatus = 'reduced_delay';
      classification = 'improved';
      impactType = 'positive';
    }

    const reasonParts: string[] = [];
    if (junctionInterventions.length > 0) {
      reasonParts.push(
        `Targeted by ${junctionInterventions.map((i) => i.type).join(', ')}`
      );
    }
    if (delayDeltaPct !== null && Math.abs(delayDeltaPct) >= 1) {
      const sign = delayDeltaPct > 0 ? '+' : '';
      reasonParts.push(`estimated approach-derived delay ${sign}${delayDeltaPct}%`);
    }
    if (approachDelta !== null && Math.abs(approachDelta) >= 0.02) {
      const sign = approachDelta > 0 ? '+' : '';
      reasonParts.push(`mean approach V/C ${sign}${approachDelta}`);
    }
    if (bottleneckStatus === 'new_bottleneck') {
      reasonParts.push('elevated bottleneck risk on connected approaches');
    }

    results.push({
      intersectionId: junction.id,
      intersectionName: junction.name,
      locality: junction.locality,
      junctionType: junction.junctionType,
      connectedRoadIds: junction.connectedRoadIds,
      dataSource: 'approach_flow_derived',
      baselineDelaySec,
      modifiedDelaySec,
      delayDeltaSec,
      delayDeltaPct,
      baselineApproachCongestion: baseApproach,
      proposedApproachCongestion: propApproach,
      approachCongestionDelta: approachDelta,
      approachCongestionDeltaPct: approachDeltaPct,
      baselineQueueMeters: null,
      modifiedQueueMeters: null,
      queueMetricAvailable: false,
      spillbackAvailable: false,
      spillbackRisk: 'unavailable',
      pedestrianWaitDeltaPct: null,
      bottleneckStatus,
      classification,
      impactType,
      reason:
        reasonParts.length > 0
          ? `${reasonParts.join('; ')}.`
          : `Connected approaches at ${junction.name} show stable modelled conditions.`,
      dataNote:
        'Delay change is derived from connected-approach simulated V/C ratios and signal interventions. Simulated queue length and spillback metrics are unavailable in the current engine output.',
    });
  }

  const order: Record<JunctionImpact['classification'], number> = {
    deteriorated: 0,
    mixed: 1,
    improved: 2,
    negligible: 3,
    unmatched: 4,
  };

  return results.sort((a, b) => {
    const rankDiff = order[a.classification] - order[b.classification];
    if (rankDiff !== 0) return rankDiff;
    return a.intersectionName.localeCompare(b.intersectionName);
  });
}
