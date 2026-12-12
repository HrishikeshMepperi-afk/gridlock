import type {
  LevelOfService,
  RoadType,
  TrafficFlow,
  VehicleDemand,
} from './network.js';

export type InterventionType =
  | 'bus_lane'
  | 'bus_signal_priority'
  | 'road_closure'
  | 'signal_timing'
  | 'speed_limit'
  | 'footpath_improvement'
  | 'junction_redesign'
  | 'road_widening'
  | 'one_way_conversion'
  | 'parking_restriction'
  | 'two_wheeler_auto_bay';

export type ScenarioStatus = 'draft' | 'ready' | 'simulated' | 'archived';

export type DirectionType =
  | 'inbound'
  | 'outbound'
  | 'bidirectional'
  | 'northbound'
  | 'southbound'
  | 'eastbound'
  | 'westbound';

export interface BusLaneInterventionConfig {
  roadId: string;
  direction: DirectionType;
  lanesAffected: number;
  laneAllocation: 'curbside' | 'median' | 'dedicated_24h' | 'peak_only';
  enabled: boolean;
}

export interface RoadClosureInterventionConfig {
  roadId: string;
  direction?: DirectionType;
  closureStatus: 'full_closure' | 'partial_closure' | 'pedestrian_only' | 'peak_hours';
  reason?: string;
}

export interface OneWayInterventionConfig {
  roadId: string;
  newDirection: Exclude<DirectionType, 'bidirectional'>;
  previousDirection?: DirectionType;
}

export interface SignalPhaseConfig {
  phaseName: string;
  approachIds: string[];
  greenDurationSec: number;
  yellowDurationSec: number;
  redDurationSec: number;
}

export interface SignalTimingInterventionConfig {
  intersectionId: string;
  phases: SignalPhaseConfig[];
  greenDurationSec: number;
  yellowDurationSec: number;
  redDurationSec: number;
  transitSignalPriority?: boolean;
}

export type InterventionConfig =
  | BusLaneInterventionConfig
  | RoadClosureInterventionConfig
  | OneWayInterventionConfig
  | SignalTimingInterventionConfig
  | Record<string, unknown>;

export interface Intervention {
  id: string;
  scenarioId: string;
  targetType: 'road' | 'intersection';
  roadId: string | null;
  intersectionId: string | null;
  targetName: string;
  type: InterventionType;
  label: string;
  summary: string;
  enabled: boolean;
  estimatedCostInrLakhs: number;
  config: InterventionConfig;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Scenario {
  id: string;
  projectId: string;
  name: string;
  description: string;
  isBaseline: boolean;
  isActive: boolean;
  status: ScenarioStatus;
  version: number;
  interventions: Intervention[];
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SimulationStatus =
  | 'queued'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed';

export interface SimulationInput {
  projectId: string;
  scenarioId: string;
  scenarioVersion: number;
  cityId: string;
  timeOfDayMinutes: number; // IST minutes from midnight (e.g., 570 = 09:30 IST)
  horizonStartMinutes?: number;
  horizonEndMinutes?: number;
  demandProfile?: VehicleDemand;
  interventions: Intervention[];
  options?: {
    maxIterations?: number;
    convergenceTolerance?: number;
    includeHourlySweep?: boolean;
  };
}

export interface TrafficMetrics {
  avgTravelTimeMin: number;
  avgVehicleSpeedKmh: number;
  twoWheelerAvgSpeedKmh: number;
  totalThroughputVph: number;
  totalThroughputPcuHr: number;
  congestionIndex: number; // 0 - 100
  publicTransportTravelTimeMin: number;
  pedestrianSafetyScore: number; // 0 - 100
  avgIntersectionDelaySec: number;
  congestedRoadKm: number;
  co2EmissionsKgPerHr: number;
}

export interface HourlyTrafficPoint {
  hour: string;
  hourIndex: number;
  baselineVolume: number;
  modifiedVolume: number;
  baselineSpeed: number;
  modifiedSpeed: number;
  baselineTransitTime: number;
  modifiedTransitTime: number;
}

export interface SimulationResult {
  id: string;
  simulationId: string;
  scenarioId: string;
  timeOfDayMinutes: number;
  roadFlows: Record<string, TrafficFlow>;
  aggregateMetrics: TrafficMetrics;
  hourlySeries: HourlyTrafficPoint[];
  createdAt: string;
}

export type MetricDirection = 'lower_is_better' | 'higher_is_better' | 'context_dependent';

export type MetricChangeInterpretation =
  | 'improvement'
  | 'deterioration'
  | 'negligible'
  | 'neutral'
  | 'unavailable';

export interface MetricComparison {
  key: string;
  label: string;
  unit: string;
  direction: MetricDirection;
  baselineValue: number | null;
  proposedValue: number | null;
  absoluteChange: number | null;
  percentageChange: number | null;
  interpretation: MetricChangeInterpretation;
  note?: string;
}

export type EntityImpactClassification =
  | 'improved'
  | 'deteriorated'
  | 'negligible'
  | 'mixed'
  | 'unmatched';

export type PresenceStatus = 'matched' | 'baseline_only' | 'proposed_only';

export interface RoadImpact {
  roadId: string;
  roadName: string;
  locality: string;
  roadType: RoadType;
  presenceStatus: PresenceStatus;
  isInterventionTarget: boolean;
  baselineVolume: number | null;
  modifiedVolume: number | null;
  volumeDeltaVph: number | null;
  volumeDeltaPct: number | null;
  baselinePcu: number | null;
  modifiedPcu: number | null;
  pcuDelta: number | null;
  pcuDeltaPct: number | null;
  baselineSpeed: number | null;
  modifiedSpeed: number | null;
  speedDeltaKmh: number | null;
  speedDeltaPct: number | null;
  baselineTravelTimeMin: number | null;
  proposedTravelTimeMin: number | null;
  travelTimeDeltaMin: number | null;
  deltaTravelTimePct: number | null;
  baselineCongestion: number | null;
  modifiedCongestion: number | null;
  congestionDelta: number | null;
  congestionDeltaPct: number | null;
  baselineLevelOfService: LevelOfService | null;
  levelOfService: LevelOfService | null;
  redistributionFlag: boolean;
  unintendedCongestionFlag: boolean;
  classification: EntityImpactClassification;
  impactType: 'positive' | 'negative' | 'mixed' | 'neutral';
  reason: string;
}

export type JunctionDataSource =
  | 'simulation_direct'
  | 'approach_flow_derived'
  | 'unavailable';

export type JunctionBottleneckStatus =
  | 'improved_flow'
  | 'reduced_delay'
  | 'increased_delay'
  | 'new_bottleneck'
  | 'stable'
  | 'unavailable';

export interface JunctionImpact {
  intersectionId: string;
  intersectionName: string;
  locality: string;
  junctionType: string;
  connectedRoadIds: string[];
  dataSource: JunctionDataSource;
  baselineDelaySec: number | null;
  modifiedDelaySec: number | null;
  delayDeltaSec: number | null;
  delayDeltaPct: number | null;
  baselineApproachCongestion: number | null;
  proposedApproachCongestion: number | null;
  approachCongestionDelta: number | null;
  approachCongestionDeltaPct: number | null;
  baselineQueueMeters: number | null;
  modifiedQueueMeters: number | null;
  queueMetricAvailable: boolean;
  spillbackAvailable: boolean;
  spillbackRisk: 'low' | 'moderate' | 'high' | 'unavailable';
  pedestrianWaitDeltaPct: number | null;
  bottleneckStatus: JunctionBottleneckStatus;
  classification: EntityImpactClassification;
  impactType: 'positive' | 'negative' | 'mixed' | 'neutral';
  reason: string;
  dataNote?: string;
}

export interface NetworkImpactSummary {
  overallOutcome: 'net_positive' | 'net_negative' | 'mixed' | 'negligible';
  headline: string;
  narrative: string;
  benefitsConcentratedInTargetArea: boolean;
  trafficDisplacedToNeighbouringRoads: boolean;
  hasSignificantTradeOffs: boolean;
  metrics: {
    avgTravelTime: MetricComparison;
    avgVehicleSpeed: MetricComparison;
    totalThroughputVph: MetricComparison;
    totalThroughputPcuHr: MetricComparison;
    congestionIndex: MetricComparison;
    busTravelTime: MetricComparison;
    avgJunctionDelay: MetricComparison;
    congestedRoadKm: MetricComparison;
  };
  networkTravelTimeImpactMin: number | null;
  networkTravelTimeImpactPct: number | null;
  trafficRedistribution: {
    redistributedRoadCount: number;
    unintendedCongestionRoadCount: number;
    maxDiversionIncreasePct: number | null;
    maxDiversionDecreasePct: number | null;
    affectedCorridorNames: string[];
  };
  counts: {
    totalRoadsEvaluated: number;
    roadsImproved: number;
    roadsDeteriorated: number;
    roadsNegligible: number;
    roadsMixed: number;
    roadsUnmatched: number;
    totalJunctionsEvaluated: number;
    junctionsImproved: number;
    junctionsDeteriorated: number;
    junctionsNegligible: number;
    junctionsUnavailable: number;
  };
}

export interface CapexCostLineItem {
  component: string;
  unit: string;
  quantity: number;
  unitCostInr: number;
  lowInr: number;
  expectedInr: number;
  highInr: number;
  assumptionBasis: string;
  provisional: boolean;
}

export interface InterventionCapexBreakdown {
  interventionId: string;
  interventionType: InterventionType;
  label: string;
  targetName: string;
  roadLengthMeters: number | null;
  lanesAffected: number | null;
  provisional: boolean;
  provisionalReasons: string[];
  items: CapexCostLineItem[];
  oneTimeCapexInr: {
    low: number;
    expected: number;
    high: number;
  };
  annualOpexInr: {
    low: number;
    expected: number;
    high: number;
  };
}

export interface CapexEstimate {
  currency: 'INR';
  assumptionVersion: string;
  assumptionDescription: string;
  provisional: boolean;
  disclaimer: string;
  totalCapexInr: {
    low: number;
    expected: number;
    high: number;
  };
  totalCapexInrCrore: {
    low: number;
    expected: number;
    high: number;
  };
  annualOpexInr: {
    low: number;
    expected: number;
    high: number;
  };
  formattedTotals: {
    low: string;
    expected: string;
    high: string;
    annualOpexExpected: string;
  };
  interventions: InterventionCapexBreakdown[];
  assumptionsUsed: Record<string, unknown>;
}

export interface AssessmentSummaryReport {
  keyBenefits: string[];
  negativeImpacts: string[];
  affectedRoads: Array<{
    roadId: string;
    roadName: string;
    locality: string;
    classification: EntityImpactClassification;
    reason: string;
  }>;
  affectedJunctions: Array<{
    intersectionId: string;
    intersectionName: string;
    locality: string;
    classification: EntityImpactClassification;
    reason: string;
  }>;
  networkTradeOffs: string[];
  capexSummary: string;
  dataLimitations: string[];
  recommendations: string[];
}

export interface SimulationAssumptionsMetadata {
  baselineEngineVersion: string;
  proposedEngineVersion: string;
  baselineTimeOfDayMinutes: number;
  proposedTimeOfDayMinutes: number;
  baselineScenarioVersion: number;
  proposedScenarioVersion: number;
  cityId: string;
  studyArea: string;
  modelType: string;
  disclaimer: string;
}

export type AssessmentStatus = 'completed' | 'failed';

export interface ImpactAssessment {
  id: string;
  projectId: string;
  simulationId: string;
  scenarioId: string;
  baselineScenarioId: string;
  proposedScenarioId: string;
  baselineSimulationId: string;
  proposedSimulationId: string;
  baselineResultId: string;
  proposedResultId: string;
  status: AssessmentStatus;
  assessmentVersion: number;
  assessedAt: string;
  simulationAssumptions: SimulationAssumptionsMetadata;
  baselineMetrics: TrafficMetrics;
  modifiedMetrics: TrafficMetrics;
  networkImpact: NetworkImpactSummary;
  roadImpacts: RoadImpact[];
  junctionImpacts: JunctionImpact[];
  capexEstimate: CapexEstimate;
  summary: AssessmentSummaryReport;
  positiveFindings: string[];
  spilloverRisks: string[];
  recommendedMitigations: string[];
  dataLimitations: string[];
  estimatedCapexInrCrore: number;
  createdAt: string;
  updatedAt: string;
}
