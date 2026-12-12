import type {
  AssessmentSummaryReport,
  CapexEstimate,
  JunctionImpact,
  NetworkImpactSummary,
  RoadImpact,
} from '../../../types/simulation.js';
import { formatInrDisplay } from './capex.service.js';

export interface SummaryBuilderInput {
  networkImpact: NetworkImpactSummary;
  roadImpacts: readonly RoadImpact[];
  junctionImpacts: readonly JunctionImpact[];
  capexEstimate: CapexEstimate;
  baselineEngineVersion: string;
  proposedEngineVersion: string;
}

export interface BuiltSummaryBundle {
  summary: AssessmentSummaryReport;
  positiveFindings: string[];
  spilloverRisks: string[];
  recommendedMitigations: string[];
  dataLimitations: string[];
}

/**
 * Generates evidence-backed benefits, trade-offs, recommendations, and data limitations
 * strictly from calculated simulation outputs and CAPEX estimates.
 * Does NOT emit unsupported claims regarding crash safety, air quality, or fuel savings.
 */
export function buildAssessmentSummary(input: SummaryBuilderInput): BuiltSummaryBundle {
  const { networkImpact, roadImpacts, junctionImpacts, capexEstimate } = input;
  const m = networkImpact.metrics;

  const keyBenefits: string[] = [];
  const negativeImpacts: string[] = [];
  const networkTradeOffs: string[] = [];
  const recommendations: string[] = [];
  const dataLimitations: string[] = [];

  // 1. Key benefits strictly from improved metrics
  if (m.avgTravelTime.interpretation === 'improvement' && m.avgTravelTime.percentageChange !== null) {
    keyBenefits.push(
      `Network average travel time reduced by ${Math.abs(m.avgTravelTime.percentageChange)}% (${m.avgTravelTime.baselineValue} to ${m.avgTravelTime.proposedValue} ${m.avgTravelTime.unit}).`
    );
  }
  if (m.avgVehicleSpeed.interpretation === 'improvement' && m.avgVehicleSpeed.percentageChange !== null) {
    keyBenefits.push(
      `Average network vehicle speed increased by ${m.avgVehicleSpeed.percentageChange}% (${m.avgVehicleSpeed.baselineValue} to ${m.avgVehicleSpeed.proposedValue} ${m.avgVehicleSpeed.unit}).`
    );
  }
  if (m.busTravelTime.interpretation === 'improvement' && m.busTravelTime.percentageChange !== null) {
    keyBenefits.push(
      `Modelled bus corridor travel time improved by ${Math.abs(m.busTravelTime.percentageChange)}% (${m.busTravelTime.baselineValue} to ${m.busTravelTime.proposedValue} ${m.busTravelTime.unit}).`
    );
  }
  if (m.congestionIndex.interpretation === 'improvement' && m.congestionIndex.absoluteChange !== null) {
    keyBenefits.push(
      `Network congestion index decreased by ${Math.abs(m.congestionIndex.absoluteChange)} points (${m.congestionIndex.baselineValue} to ${m.congestionIndex.proposedValue}).`
    );
  }
  if (m.avgJunctionDelay.interpretation === 'improvement' && m.avgJunctionDelay.percentageChange !== null) {
    keyBenefits.push(
      `Approach-derived average junction delay decreased by ${Math.abs(m.avgJunctionDelay.percentageChange)}% (${m.avgJunctionDelay.baselineValue} to ${m.avgJunctionDelay.proposedValue} ${m.avgJunctionDelay.unit}).`
    );
  }
  if (networkImpact.counts.roadsImproved > 0) {
    keyBenefits.push(
      `${networkImpact.counts.roadsImproved} of ${networkImpact.counts.totalRoadsEvaluated} evaluated road segment(s) showed modelled performance improvements.`
    );
  }
  if (keyBenefits.length === 0) {
    keyBenefits.push(
      'No statistically significant network-wide traffic improvements were observed in the modelled metrics.'
    );
  }

  // 2. Negative impacts strictly from deteriorated metrics and corridors
  if (m.avgTravelTime.interpretation === 'deterioration' && m.avgTravelTime.percentageChange !== null) {
    negativeImpacts.push(
      `Network average travel time increased by ${m.avgTravelTime.percentageChange}% (${m.avgTravelTime.baselineValue} to ${m.avgTravelTime.proposedValue} ${m.avgTravelTime.unit}).`
    );
  }
  if (m.avgVehicleSpeed.interpretation === 'deterioration' && m.avgVehicleSpeed.percentageChange !== null) {
    negativeImpacts.push(
      `Average network vehicle speed decreased by ${Math.abs(m.avgVehicleSpeed.percentageChange)}% (${m.avgVehicleSpeed.baselineValue} to ${m.avgVehicleSpeed.proposedValue} ${m.avgVehicleSpeed.unit}).`
    );
  }
  if (m.congestionIndex.interpretation === 'deterioration' && m.congestionIndex.absoluteChange !== null) {
    negativeImpacts.push(
      `Network congestion index rose by +${m.congestionIndex.absoluteChange} points (${m.congestionIndex.baselineValue} to ${m.congestionIndex.proposedValue}).`
    );
  }
  if (m.totalThroughputVph.interpretation === 'deterioration' && m.totalThroughputVph.percentageChange !== null) {
    negativeImpacts.push(
      `Total vehicle throughput dropped by ${Math.abs(m.totalThroughputVph.percentageChange)}% (${m.totalThroughputVph.baselineValue} to ${m.totalThroughputVph.proposedValue} ${m.totalThroughputVph.unit}).`
    );
  }
  if (m.avgJunctionDelay.interpretation === 'deterioration' && m.avgJunctionDelay.percentageChange !== null) {
    negativeImpacts.push(
      `Approach-derived average junction delay worsened by +${m.avgJunctionDelay.percentageChange}% (${m.avgJunctionDelay.baselineValue} to ${m.avgJunctionDelay.proposedValue} ${m.avgJunctionDelay.unit}).`
    );
  }

  const unintendedRoads = roadImpacts.filter((r) => r.unintendedCongestionFlag);
  if (unintendedRoads.length > 0) {
    negativeImpacts.push(
      `Unintended spillover congestion detected on ${unintendedRoads.length} surrounding road(s): ${unintendedRoads
        .slice(0, 5)
        .map((r) => r.roadName)
        .join(', ')}.`
    );
  }

  const bottleneckJunctions = junctionImpacts.filter(
    (j) => j.bottleneckStatus === 'new_bottleneck'
  );
  if (bottleneckJunctions.length > 0) {
    negativeImpacts.push(
      `New or intensified bottleneck pressure identified at ${bottleneckJunctions.length} junction(s): ${bottleneckJunctions
        .slice(0, 5)
        .map((j) => j.intersectionName)
        .join(', ')}.`
    );
  }

  // 3. Network trade-offs
  if (
    m.busTravelTime.interpretation === 'improvement' &&
    (m.avgVehicleSpeed.interpretation === 'deterioration' ||
      m.congestionIndex.interpretation === 'deterioration')
  ) {
    networkTradeOffs.push(
      'Public transport priority gains (faster bus corridor travel time) come at the expense of higher mixed-traffic congestion on general-purpose lanes.'
    );
  }
  if (networkImpact.benefitsConcentratedInTargetArea) {
    networkTradeOffs.push(
      'Observed road improvements are localized to directly modified corridors without broad positive spillovers onto parallel streets.'
    );
  }
  if (networkImpact.trafficRedistribution.redistributedRoadCount > 0) {
    networkTradeOffs.push(
      `Volume redistribution exceeded 10% on ${networkImpact.trafficRedistribution.redistributedRoadCount} non-target corridor(s), indicating route-choice diversion across the surrounding network.`
    );
  }
  if (networkImpact.counts.roadsUnmatched > 0) {
    networkTradeOffs.push(
      `${networkImpact.counts.roadsUnmatched} road segment(s) appeared in only one simulation run and were excluded from matched deltas.`
    );
  }
  if (networkTradeOffs.length === 0) {
    networkTradeOffs.push(
      'No major directional conflict was observed across evaluated network-level traffic indicators.'
    );
  }

  // 4. Data limitations (honest reporting of model constraints)
  dataLimitations.push(
    'All traffic metrics are modelled estimates from a static IRC:106 PCU Frank-Wolfe equilibrium assignment model and do not represent field-observed traffic counts or live probe speeds.'
  );
  if (junctionImpacts.some((j) => !j.queueMetricAvailable)) {
    dataLimitations.push(
      'Simulated per-junction queue lengths and link spillback propagation are not emitted by the current static simulation engine and are reported as unavailable.'
    );
  }
  if (junctionImpacts.some((j) => j.dataSource === 'approach_flow_derived')) {
    dataLimitations.push(
      'Junction delay changes are derived from connected-approach simulated V/C ratios and intervention factors rather than microsimulation signal actuation.'
    );
  }
  dataLimitations.push(
    'Emissions, fuel consumption, crash safety, and mode-shift elasticity are not evaluated as verified outcomes because the current simulation engine does not model dynamic modal shift or vehicle emission factors.'
  );
  if (capexEstimate.provisional) {
    dataLimitations.push(
      `CAPEX estimates (${capexEstimate.assumptionVersion}) are provisional planning-stage INR approximations and require state PWD/municipal Schedule of Rates (SoR) verification.`
    );
  }
  if (input.baselineEngineVersion !== input.proposedEngineVersion) {
    dataLimitations.push(
      `Baseline (${input.baselineEngineVersion}) and proposed (${input.proposedEngineVersion}) runs used different engine versions; re-run both scenarios on the same engine version for strict parity.`
    );
  }

  // 5. Evidence-backed recommendations
  if (unintendedRoads.length > 0) {
    recommendations.push(
      `Conduct targeted mitigation review (turning restrictions, parking enforcement, or signal progression) on spillover-affected corridor(s): ${unintendedRoads
        .slice(0, 3)
        .map((r) => r.roadName)
        .join(', ')}.`
    );
  }
  if (bottleneckJunctions.length > 0) {
    recommendations.push(
      `Perform microsimulation or field turning-movement counts at bottleneck junction(s) (${bottleneckJunctions
        .slice(0, 3)
        .map((j) => j.intersectionName)
        .join(', ')}) to verify queue storage and spillback risk.`
    );
  }
  if (networkImpact.overallOutcome === 'net_negative') {
    recommendations.push(
      'Do not advance the current intervention bundle to implementation without redesign; test paired junction optimization or staggered peak-hour controls in a revised scenario.'
    );
  } else if (networkImpact.overallOutcome === 'mixed') {
    recommendations.push(
      'Consider a phased pilot trial with traffic police monitoring on adjacent diversion corridors before committing full permanent civil CAPEX.'
    );
  } else if (networkImpact.overallOutcome === 'net_positive') {
    recommendations.push(
      'Advance the scenario to field validation (classified volume counts, bus travel-time surveys) and detailed SoR cost estimation prior to DPR approval.'
    );
  } else {
    recommendations.push(
      'Modelled network impact is minimal; review intervention scope, demand horizon, or corridor selection before allocating capital expenditure.'
    );
  }
  if (networkImpact.counts.roadsUnmatched > 0) {
    recommendations.push(
      `Reconcile ${networkImpact.counts.roadsUnmatched} unmatched road segment(s) between baseline and proposed simulation results before final authority sign-off.`
    );
  }

  const capexSummary =
    capexEstimate.interventions.length > 0
      ? `Provisional one-time CAPEX across ${capexEstimate.interventions.length} enabled intervention(s): ${capexEstimate.formattedTotals.expected} (range ${formatInrDisplay(capexEstimate.totalCapexInr.low)} to ${formatInrDisplay(capexEstimate.totalCapexInr.high)}), plus estimated annual OPEX of ${capexEstimate.formattedTotals.annualOpexExpected}.`
      : 'No enabled interventions in the proposed scenario; estimated CAPEX is ₹0.';

  const affectedRoads = roadImpacts
    .filter((r) => r.classification !== 'negligible')
    .slice(0, 15)
    .map((r) => ({
      roadId: r.roadId,
      roadName: r.roadName,
      locality: r.locality,
      classification: r.classification,
      reason: r.reason,
    }));

  const affectedJunctions = junctionImpacts
    .filter((j) => j.classification !== 'negligible' && j.dataSource !== 'unavailable')
    .slice(0, 10)
    .map((j) => ({
      intersectionId: j.intersectionId,
      intersectionName: j.intersectionName,
      locality: j.locality,
      classification: j.classification,
      reason: j.reason,
    }));

  const summary: AssessmentSummaryReport = {
    keyBenefits,
    negativeImpacts,
    affectedRoads,
    affectedJunctions,
    networkTradeOffs,
    capexSummary,
    dataLimitations,
    recommendations,
  };

  return {
    summary,
    positiveFindings: keyBenefits,
    spilloverRisks: negativeImpacts,
    recommendedMitigations: recommendations,
    dataLimitations,
  };
}
