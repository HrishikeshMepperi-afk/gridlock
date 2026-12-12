import type { Road, TrafficFlow } from '../../../types/network.js';
import type {
  JunctionImpact,
  NetworkImpactSummary,
  RoadImpact,
  TrafficMetrics,
} from '../../../types/simulation.js';
import {
  buildMetricComparison,
  computeAbsoluteChange,
  computePercentageChange,
  roundTo,
} from '../calculators/percentage-change.calculator.js';
import { computeThroughputFromRoadFlows } from '../calculators/throughput.calculator.js';
import { computeFlowWeightedNetworkTravelTimeMin } from '../calculators/travel-time.calculator.js';

export interface NetworkImpactInput {
  baselineMetrics: TrafficMetrics;
  proposedMetrics: TrafficMetrics;
  baselineFlows: Readonly<Record<string, TrafficFlow>>;
  proposedFlows: Readonly<Record<string, TrafficFlow>>;
  roadsById: ReadonlyMap<string, Road>;
  roadImpacts: readonly RoadImpact[];
  junctionImpacts: readonly JunctionImpact[];
}

function deriveMeanJunctionDelay(
  junctionImpacts: readonly JunctionImpact[],
  which: 'baseline' | 'proposed',
  fallbackValue: number
): number | null {
  const vals = junctionImpacts
    .map((j) => (which === 'baseline' ? j.baselineDelaySec : j.modifiedDelaySec))
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  if (vals.length === 0) {
    return Number.isFinite(fallbackValue) ? fallbackValue : null;
  }
  return roundTo(vals.reduce((s, v) => s + v, 0) / vals.length, 1);
}

export function computeNetworkImpact(input: NetworkImpactInput): NetworkImpactSummary {
  const { baselineMetrics, proposedMetrics, roadImpacts, junctionImpacts } = input;

  const baseFlowTotals = computeThroughputFromRoadFlows(input.baselineFlows);
  const propFlowTotals = computeThroughputFromRoadFlows(input.proposedFlows);

  const baselineVph =
    baselineMetrics.totalThroughputVph || baseFlowTotals.totalVolumeVph;
  const proposedVph =
    proposedMetrics.totalThroughputVph || propFlowTotals.totalVolumeVph;
  const baselinePcu =
    baselineMetrics.totalThroughputPcuHr || baseFlowTotals.totalPcuPerHour;
  const proposedPcu =
    proposedMetrics.totalThroughputPcuHr || propFlowTotals.totalPcuPerHour;

  const baseJunctionDelay = deriveMeanJunctionDelay(
    junctionImpacts,
    'baseline',
    baselineMetrics.avgIntersectionDelaySec
  );
  const propJunctionDelay = deriveMeanJunctionDelay(
    junctionImpacts,
    'proposed',
    proposedMetrics.avgIntersectionDelaySec
  );

  const avgTravelTime = buildMetricComparison({
    key: 'avgTravelTimeMin',
    label: 'Average Travel Time',
    unit: 'min',
    direction: 'lower_is_better',
    baselineValue: baselineMetrics.avgTravelTimeMin,
    proposedValue: proposedMetrics.avgTravelTimeMin,
    decimals: 2,
  });

  const avgVehicleSpeed = buildMetricComparison({
    key: 'avgVehicleSpeedKmh',
    label: 'Average Network Speed',
    unit: 'km/h',
    direction: 'higher_is_better',
    baselineValue: baselineMetrics.avgVehicleSpeedKmh,
    proposedValue: proposedMetrics.avgVehicleSpeedKmh,
    decimals: 1,
  });

  const totalThroughputVph = buildMetricComparison({
    key: 'totalThroughputVph',
    label: 'Total Vehicle Throughput',
    unit: 'veh/hr',
    direction: 'higher_is_better',
    baselineValue: baselineVph,
    proposedValue: proposedVph,
    decimals: 0,
  });

  const totalThroughputPcuHr = buildMetricComparison({
    key: 'totalThroughputPcuHr',
    label: 'Total Network Flow (PCU)',
    unit: 'PCU/hr',
    direction: 'higher_is_better',
    baselineValue: baselinePcu,
    proposedValue: proposedPcu,
    decimals: 0,
  });

  const congestionIndex = buildMetricComparison({
    key: 'congestionIndex',
    label: 'Network Congestion Index',
    unit: 'index (0-100)',
    direction: 'lower_is_better',
    baselineValue: baselineMetrics.congestionIndex,
    proposedValue: proposedMetrics.congestionIndex,
    decimals: 1,
  });

  const busTravelTime = buildMetricComparison({
    key: 'publicTransportTravelTimeMin',
    label: 'Bus Corridor Travel Time',
    unit: 'min',
    direction: 'lower_is_better',
    baselineValue: baselineMetrics.publicTransportTravelTimeMin,
    proposedValue: proposedMetrics.publicTransportTravelTimeMin,
    decimals: 1,
  });

  const avgJunctionDelay = buildMetricComparison({
    key: 'avgIntersectionDelaySec',
    label: 'Average Junction Delay',
    unit: 'sec',
    direction: 'lower_is_better',
    baselineValue: baseJunctionDelay,
    proposedValue: propJunctionDelay,
    decimals: 1,
    note:
      junctionImpacts.some((j) => j.dataSource === 'approach_flow_derived')
        ? 'Derived from connected-approach simulated congestion and signal intervention adjustments.'
        : undefined,
  });

  const congestedRoadKm = buildMetricComparison({
    key: 'congestedRoadKm',
    label: 'Congested Road Length (V/C >= 0.72)',
    unit: 'km',
    direction: 'lower_is_better',
    baselineValue: baselineMetrics.congestedRoadKm,
    proposedValue: proposedMetrics.congestedRoadKm,
    decimals: 2,
  });

  // Flow-weighted network link travel-time check (fallback to aggregate avgTravelTime)
  const baseWeightedTt = computeFlowWeightedNetworkTravelTimeMin(
    input.baselineFlows,
    input.roadsById
  );
  const propWeightedTt = computeFlowWeightedNetworkTravelTimeMin(
    input.proposedFlows,
    input.roadsById
  );
  const networkTravelTimeImpactMin =
    baseWeightedTt !== null && propWeightedTt !== null
      ? computeAbsoluteChange(baseWeightedTt, propWeightedTt, 2)
      : avgTravelTime.absoluteChange;
  const networkTravelTimeImpactPct =
    baseWeightedTt !== null && propWeightedTt !== null
      ? computePercentageChange(baseWeightedTt, propWeightedTt, 2)
      : avgTravelTime.percentageChange;

  // Entity counts
  let roadsImproved = 0;
  let roadsDeteriorated = 0;
  let roadsNegligible = 0;
  let roadsMixed = 0;
  let roadsUnmatched = 0;

  let targetImproved = 0;
  let nonTargetImproved = 0;

  const redistributedRoads: RoadImpact[] = [];
  const unintendedCongestionRoads: RoadImpact[] = [];
  let maxDiversionIncreasePct: number | null = null;
  let maxDiversionDecreasePct: number | null = null;

  for (const r of roadImpacts) {
    if (r.classification === 'improved') {
      roadsImproved += 1;
      if (r.isInterventionTarget) targetImproved += 1;
      else nonTargetImproved += 1;
    } else if (r.classification === 'deteriorated') {
      roadsDeteriorated += 1;
    } else if (r.classification === 'mixed') {
      roadsMixed += 1;
    } else if (r.classification === 'unmatched') {
      roadsUnmatched += 1;
    } else {
      roadsNegligible += 1;
    }

    if (r.redistributionFlag) {
      redistributedRoads.push(r);
    }
    if (r.unintendedCongestionFlag) {
      unintendedCongestionRoads.push(r);
    }
    if (r.volumeDeltaPct !== null) {
      if (
        r.volumeDeltaPct > 0 &&
        (maxDiversionIncreasePct === null || r.volumeDeltaPct > maxDiversionIncreasePct)
      ) {
        maxDiversionIncreasePct = r.volumeDeltaPct;
      }
      if (
        r.volumeDeltaPct < 0 &&
        (maxDiversionDecreasePct === null || r.volumeDeltaPct < maxDiversionDecreasePct)
      ) {
        maxDiversionDecreasePct = r.volumeDeltaPct;
      }
    }
  }

  let junctionsImproved = 0;
  let junctionsDeteriorated = 0;
  let junctionsNegligible = 0;
  let junctionsUnavailable = 0;

  for (const j of junctionImpacts) {
    if (j.classification === 'improved') junctionsImproved += 1;
    else if (j.classification === 'deteriorated') junctionsDeteriorated += 1;
    else if (j.dataSource === 'unavailable' || j.classification === 'unmatched')
      junctionsUnavailable += 1;
    else junctionsNegligible += 1;
  }

  // Evaluate overall outcome from core network metrics + spillover balance
  const coreMetrics = [
    avgTravelTime,
    avgVehicleSpeed,
    congestionIndex,
    busTravelTime,
    avgJunctionDelay,
  ];
  const improvements = coreMetrics.filter((m) => m.interpretation === 'improvement').length;
  const deteriorations = coreMetrics.filter((m) => m.interpretation === 'deterioration').length;

  const benefitsConcentratedInTargetArea =
    targetImproved > 0 && nonTargetImproved === 0;
  const trafficDisplacedToNeighbouringRoads =
    redistributedRoads.length > 0 || unintendedCongestionRoads.length > 0;
  const hasSignificantTradeOffs =
    (improvements > 0 && deteriorations > 0) ||
    unintendedCongestionRoads.length > 0 ||
    (roadsImproved > 0 && roadsDeteriorated > 0) ||
    (busTravelTime.interpretation === 'improvement' &&
      avgVehicleSpeed.interpretation === 'deterioration');

  let overallOutcome: NetworkImpactSummary['overallOutcome'];
  if (improvements === 0 && deteriorations === 0 && roadsImproved === 0 && roadsDeteriorated === 0) {
    overallOutcome = 'negligible';
  } else if (deteriorations === 0 && improvements > 0 && unintendedCongestionRoads.length === 0) {
    overallOutcome = 'net_positive';
  } else if (improvements === 0 && deteriorations > 0) {
    overallOutcome = 'net_negative';
  } else if (improvements > deteriorations && !unintendedCongestionRoads.length) {
    overallOutcome = 'net_positive';
  } else if (deteriorations > improvements) {
    overallOutcome = 'net_negative';
  } else {
    overallOutcome = 'mixed';
  }

  const headlineMap: Record<NetworkImpactSummary['overallOutcome'], string> = {
    net_positive:
      'Proposed interventions yield net network-wide mobility improvements under modelled conditions.',
    net_negative:
      'Proposed interventions result in net network-wide traffic deterioration under modelled conditions.',
    mixed:
      'Proposed interventions produce localized gains accompanied by measurable network trade-offs.',
    negligible:
      'Proposed interventions produce minimal modelled impact across the study network.',
  };

  const narrativeParts: string[] = [headlineMap[overallOutcome]];
  if (benefitsConcentratedInTargetArea) {
    narrativeParts.push(
      'Positive road-level changes are concentrated on the directly modified corridor(s) rather than distributed across the surrounding network.'
    );
  }
  if (trafficDisplacedToNeighbouringRoads) {
    narrativeParts.push(
      `Traffic redistribution affects ${redistributedRoads.length} surrounding corridor(s), with ${unintendedCongestionRoads.length} experiencing unintended congestion increases.`
    );
  }
  if (hasSignificantTradeOffs) {
    narrativeParts.push(
      `Trade-offs were observed (${roadsImproved} road(s) improved vs. ${roadsDeteriorated} deteriorated; ${junctionsImproved} junction(s) improved vs. ${junctionsDeteriorated} deteriorated).`
    );
  }

  return {
    overallOutcome,
    headline: headlineMap[overallOutcome],
    narrative: narrativeParts.join(' '),
    benefitsConcentratedInTargetArea,
    trafficDisplacedToNeighbouringRoads,
    hasSignificantTradeOffs,
    metrics: {
      avgTravelTime,
      avgVehicleSpeed,
      totalThroughputVph,
      totalThroughputPcuHr,
      congestionIndex,
      busTravelTime,
      avgJunctionDelay,
      congestedRoadKm,
    },
    networkTravelTimeImpactMin,
    networkTravelTimeImpactPct,
    trafficRedistribution: {
      redistributedRoadCount: redistributedRoads.length,
      unintendedCongestionRoadCount: unintendedCongestionRoads.length,
      maxDiversionIncreasePct,
      maxDiversionDecreasePct,
      affectedCorridorNames: Array.from(
        new Set([
          ...unintendedCongestionRoads.map((r) => r.roadName),
          ...redistributedRoads.map((r) => r.roadName),
        ])
      ).slice(0, 10),
    },
    counts: {
      totalRoadsEvaluated: roadImpacts.length,
      roadsImproved,
      roadsDeteriorated,
      roadsNegligible,
      roadsMixed,
      roadsUnmatched,
      totalJunctionsEvaluated: junctionImpacts.length,
      junctionsImproved,
      junctionsDeteriorated,
      junctionsNegligible,
      junctionsUnavailable,
    },
  };
}
