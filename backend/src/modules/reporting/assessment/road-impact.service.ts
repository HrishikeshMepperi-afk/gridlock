import type { Road, TrafficFlow } from '../../../types/network.js';
import type { Intervention, RoadImpact } from '../../../types/simulation.js';
import {
  classifyRoadImpact,
  detectTrafficRedistribution,
  detectUnintendedCongestion,
} from '../calculators/congestion.calculator.js';
import {
  computeAbsoluteChange,
  computePercentageChange,
  roundTo,
} from '../calculators/percentage-change.calculator.js';
import { computeRoadTravelTimeMin } from '../calculators/travel-time.calculator.js';

export interface RoadImpactAnalysisInput {
  baselineFlows: Readonly<Record<string, TrafficFlow>>;
  proposedFlows: Readonly<Record<string, TrafficFlow>>;
  roadsById: ReadonlyMap<string, Road>;
  interventions: readonly Intervention[];
}

function buildRoadReason(params: {
  roadName: string;
  presenceStatus: RoadImpact['presenceStatus'];
  isClosedInProposed: boolean;
  isInterventionTarget: boolean;
  redistributionFlag: boolean;
  unintendedCongestionFlag: boolean;
  speedDeltaPct: number | null;
  volumeDeltaPct: number | null;
  deltaTravelTimePct: number | null;
  congestionDelta: number | null;
  classification: RoadImpact['classification'];
}): string {
  if (params.presenceStatus === 'baseline_only') {
    return `${params.roadName} appeared in the baseline simulation result but was absent from the proposed simulation result; manual network parity check required.`;
  }
  if (params.presenceStatus === 'proposed_only') {
    return `${params.roadName} appeared only in the proposed simulation result and could not be matched to a baseline link.`;
  }
  if (params.isClosedInProposed) {
    return `${params.roadName} is closed to general traffic in the proposed scenario; vehicle flow is diverted onto adjacent corridors.`;
  }

  const parts: string[] = [];
  if (params.isInterventionTarget) {
    parts.push('Direct intervention corridor');
  } else if (params.unintendedCongestionFlag) {
    parts.push('Unintended spillover congestion on non-target corridor');
  } else if (params.redistributionFlag) {
    parts.push('Significant traffic redistribution detected');
  }

  if (params.volumeDeltaPct !== null && Math.abs(params.volumeDeltaPct) >= 2) {
    const dir = params.volumeDeltaPct > 0 ? '+' : '';
    parts.push(`volume ${dir}${params.volumeDeltaPct}%`);
  }
  if (params.speedDeltaPct !== null && Math.abs(params.speedDeltaPct) >= 2) {
    const dir = params.speedDeltaPct > 0 ? '+' : '';
    parts.push(`speed ${dir}${params.speedDeltaPct}%`);
  }
  if (params.deltaTravelTimePct !== null && Math.abs(params.deltaTravelTimePct) >= 2) {
    const dir = params.deltaTravelTimePct > 0 ? '+' : '';
    parts.push(`travel time ${dir}${params.deltaTravelTimePct}%`);
  }
  if (params.congestionDelta !== null && Math.abs(params.congestionDelta) >= 0.03) {
    const dir = params.congestionDelta > 0 ? '+' : '';
    parts.push(`V/C congestion ${dir}${roundTo(params.congestionDelta, 2)}`);
  }

  if (parts.length === 0) {
    return `Negligible modelled change on ${params.roadName} (${params.classification}).`;
  }

  return `${parts.join('; ')}.`;
}

/**
 * Evaluates every road appearing in either the baseline or proposed simulation result.
 * Unmatched roads are retained explicitly rather than silently discarded.
 */
export function computeRoadImpacts(input: RoadImpactAnalysisInput): RoadImpact[] {
  const targetRoadIds = new Set<string>();
  for (const item of input.interventions) {
    if (item.enabled && item.roadId) {
      targetRoadIds.add(item.roadId);
    }
  }

  const allRoadIds = new Set<string>([
    ...Object.keys(input.baselineFlows),
    ...Object.keys(input.proposedFlows),
  ]);

  const impacts: RoadImpact[] = [];

  for (const roadId of allRoadIds) {
    const base = input.baselineFlows[roadId];
    const prop = input.proposedFlows[roadId];
    const roadMeta = input.roadsById.get(roadId);

    const roadName = roadMeta?.name ?? `Unmapped Road (${roadId.slice(0, 8)})`;
    const locality = roadMeta?.locality ?? 'Unspecified';
    const roadType = roadMeta?.roadType ?? 'arterial';
    const lengthMeters = roadMeta?.lengthMeters ?? null;
    const isInterventionTarget = targetRoadIds.has(roadId);

    if (base && !prop) {
      const baseTt = computeRoadTravelTimeMin(
        lengthMeters,
        base.avgSpeedKmh,
        base.congestionLevel === 'closed'
      );
      impacts.push({
        roadId,
        roadName,
        locality,
        roadType,
        presenceStatus: 'baseline_only',
        isInterventionTarget,
        baselineVolume: base.volumeVph,
        modifiedVolume: null,
        volumeDeltaVph: null,
        volumeDeltaPct: null,
        baselinePcu: base.pcuPerHour,
        modifiedPcu: null,
        pcuDelta: null,
        pcuDeltaPct: null,
        baselineSpeed: base.avgSpeedKmh,
        modifiedSpeed: null,
        speedDeltaKmh: null,
        speedDeltaPct: null,
        baselineTravelTimeMin: baseTt,
        proposedTravelTimeMin: null,
        travelTimeDeltaMin: null,
        deltaTravelTimePct: null,
        baselineCongestion: base.congestionScore,
        modifiedCongestion: null,
        congestionDelta: null,
        congestionDeltaPct: null,
        baselineLevelOfService: base.levelOfService,
        levelOfService: null,
        redistributionFlag: false,
        unintendedCongestionFlag: false,
        classification: 'unmatched',
        impactType: 'neutral',
        reason: buildRoadReason({
          roadName,
          presenceStatus: 'baseline_only',
          isClosedInProposed: false,
          isInterventionTarget,
          redistributionFlag: false,
          unintendedCongestionFlag: false,
          speedDeltaPct: null,
          volumeDeltaPct: null,
          deltaTravelTimePct: null,
          congestionDelta: null,
          classification: 'unmatched',
        }),
      });
      continue;
    }

    if (!base && prop) {
      const propTt = computeRoadTravelTimeMin(
        lengthMeters,
        prop.avgSpeedKmh,
        prop.congestionLevel === 'closed'
      );
      impacts.push({
        roadId,
        roadName,
        locality,
        roadType,
        presenceStatus: 'proposed_only',
        isInterventionTarget,
        baselineVolume: null,
        modifiedVolume: prop.volumeVph,
        volumeDeltaVph: null,
        volumeDeltaPct: null,
        baselinePcu: null,
        modifiedPcu: prop.pcuPerHour,
        pcuDelta: null,
        pcuDeltaPct: null,
        baselineSpeed: null,
        modifiedSpeed: prop.avgSpeedKmh,
        speedDeltaKmh: null,
        speedDeltaPct: null,
        baselineTravelTimeMin: null,
        proposedTravelTimeMin: propTt,
        travelTimeDeltaMin: null,
        deltaTravelTimePct: null,
        baselineCongestion: null,
        modifiedCongestion: prop.congestionScore,
        congestionDelta: null,
        congestionDeltaPct: null,
        baselineLevelOfService: null,
        levelOfService: prop.levelOfService,
        redistributionFlag: false,
        unintendedCongestionFlag: false,
        classification: 'unmatched',
        impactType: 'neutral',
        reason: buildRoadReason({
          roadName,
          presenceStatus: 'proposed_only',
          isClosedInProposed: prop.congestionLevel === 'closed',
          isInterventionTarget,
          redistributionFlag: false,
          unintendedCongestionFlag: false,
          speedDeltaPct: null,
          volumeDeltaPct: null,
          deltaTravelTimePct: null,
          congestionDelta: null,
          classification: 'unmatched',
        }),
      });
      continue;
    }

    // Both baseline and proposed flows exist
    const bFlow = base!;
    const pFlow = prop!;
    const isClosedInProposed = pFlow.congestionLevel === 'closed';

    const volumeDeltaVph = computeAbsoluteChange(bFlow.volumeVph, pFlow.volumeVph, 0);
    const volumeDeltaPct = computePercentageChange(bFlow.volumeVph, pFlow.volumeVph, 2);
    const pcuDelta = computeAbsoluteChange(bFlow.pcuPerHour, pFlow.pcuPerHour, 1);
    const pcuDeltaPct = computePercentageChange(bFlow.pcuPerHour, pFlow.pcuPerHour, 2);
    const speedDeltaKmh = computeAbsoluteChange(bFlow.avgSpeedKmh, pFlow.avgSpeedKmh, 2);
    const speedDeltaPct = computePercentageChange(bFlow.avgSpeedKmh, pFlow.avgSpeedKmh, 2);

    const baselineTravelTimeMin = computeRoadTravelTimeMin(
      lengthMeters,
      bFlow.avgSpeedKmh,
      bFlow.congestionLevel === 'closed'
    );
    const proposedTravelTimeMin = computeRoadTravelTimeMin(
      lengthMeters,
      pFlow.avgSpeedKmh,
      isClosedInProposed
    );
    const travelTimeDeltaMin = computeAbsoluteChange(
      baselineTravelTimeMin,
      proposedTravelTimeMin,
      2
    );
    const deltaTravelTimePct = computePercentageChange(
      baselineTravelTimeMin,
      proposedTravelTimeMin,
      2
    );

    const congestionDelta = computeAbsoluteChange(
      bFlow.congestionScore,
      pFlow.congestionScore,
      3
    );
    const congestionDeltaPct = computePercentageChange(
      bFlow.congestionScore,
      pFlow.congestionScore,
      2
    );

    const redistributionFlag = detectTrafficRedistribution(
      isInterventionTarget,
      volumeDeltaPct,
      pcuDeltaPct
    );
    const unintendedCongestionFlag = detectUnintendedCongestion(
      isInterventionTarget,
      bFlow.congestionScore,
      pFlow.congestionScore
    );

    const { classification, impactType } = classifyRoadImpact({
      isClosedInProposed,
      speedDeltaPct,
      travelTimeDeltaPct: deltaTravelTimePct,
      congestionDelta,
      volumeDeltaPct,
      isInterventionTarget,
    });

    impacts.push({
      roadId,
      roadName,
      locality,
      roadType,
      presenceStatus: 'matched',
      isInterventionTarget,
      baselineVolume: bFlow.volumeVph,
      modifiedVolume: pFlow.volumeVph,
      volumeDeltaVph,
      volumeDeltaPct,
      baselinePcu: bFlow.pcuPerHour,
      modifiedPcu: pFlow.pcuPerHour,
      pcuDelta,
      pcuDeltaPct,
      baselineSpeed: bFlow.avgSpeedKmh,
      modifiedSpeed: pFlow.avgSpeedKmh,
      speedDeltaKmh,
      speedDeltaPct,
      baselineTravelTimeMin,
      proposedTravelTimeMin,
      travelTimeDeltaMin,
      deltaTravelTimePct,
      baselineCongestion: bFlow.congestionScore,
      modifiedCongestion: pFlow.congestionScore,
      congestionDelta,
      congestionDeltaPct,
      baselineLevelOfService: bFlow.levelOfService,
      levelOfService: pFlow.levelOfService,
      redistributionFlag,
      unintendedCongestionFlag,
      classification,
      impactType,
      reason: buildRoadReason({
        roadName,
        presenceStatus: 'matched',
        isClosedInProposed,
        isInterventionTarget,
        redistributionFlag,
        unintendedCongestionFlag,
        speedDeltaPct,
        volumeDeltaPct,
        deltaTravelTimePct,
        congestionDelta,
        classification,
      }),
    });
  }

  // Deterministic ordering: deteriorated & unintended congestion first, then targets, then name
  const rankOrder: Record<RoadImpact['classification'], number> = {
    deteriorated: 0,
    mixed: 1,
    improved: 2,
    negligible: 3,
    unmatched: 4,
  };

  return impacts.sort((a, b) => {
    const rankDiff = rankOrder[a.classification] - rankOrder[b.classification];
    if (rankDiff !== 0) return rankDiff;
    const congDiff = Math.abs(b.congestionDelta ?? 0) - Math.abs(a.congestionDelta ?? 0);
    if (Math.abs(congDiff) > 1e-6) return congDiff;
    return a.roadName.localeCompare(b.roadName);
  });
}
