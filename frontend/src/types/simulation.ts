import type {
  Coordinate,
  Road,
  Intersection,
  BusRoute,
  TrafficFlow,
  TrafficMetrics,
  RoadImpactRecord,
  HourlyTrafficPoint,
  ModalImpactRecord,
} from './traffic';

export type InterventionType =
  | 'bus_lane'
  | 'road_closure'
  | 'signal_timing'
  | 'speed_limit'
  | 'footpath_improvement'
  | 'junction_redesign'
  | 'road_widening'
  | 'one_way_conversion'
  | 'parking_restriction'
  | 'two_wheeler_auto_bay';

/** Backwards-compatible alias */
export type ModificationType = InterventionType;

export interface BusLaneConfig {
  direction: 'inbound' | 'outbound' | 'bidirectional';
  enforcement: 'dedicated_24h' | 'peak_only';
  lanesConverted: 1 | 2;
}

export interface RoadClosureConfig {
  closureType: 'full_pedestrian' | 'emergency_only' | 'peak_hours';
  allowTransit: boolean;
  detourCorridorNote: string;
}

export interface SignalTimingConfig {
  cycleLengthSec: number;
  greenSplitPercent: number;
  transitSignalPriority: boolean;
}

export interface SpeedLimitConfig {
  newSpeedLimitKmh: number;
  trafficCalming: boolean;
  noParkingEnforcement?: boolean;
}

export interface FootpathConfig {
  targetWidthM: number;
  raisedCrossings: boolean;
  autoRickshawBay: boolean;
}

export interface JunctionRedesignConfig {
  designType: 'channelised_left' | 'protected_pedestrian' | 'bus_queue_jump';
  signalSynchronisation: boolean;
}

export type InterventionConfig =
  | { type: 'bus_lane'; params: BusLaneConfig }
  | { type: 'road_closure'; params: RoadClosureConfig }
  | { type: 'signal_timing'; params: SignalTimingConfig }
  | { type: 'speed_limit'; params: SpeedLimitConfig }
  | { type: 'footpath_improvement'; params: FootpathConfig }
  | { type: 'junction_redesign'; params: JunctionRedesignConfig };

export type ModificationConfig = InterventionConfig;

export interface Intervention {
  id: string;
  targetType: 'road' | 'intersection';
  targetId: string;
  targetName: string;
  type: InterventionType;
  label: string;
  summary: string;
  enabled: boolean;
  /** Indicative capital expenditure estimate in INR Lakhs */
  estimatedCostInrLakhs: number;
  createdAt: string;
  createdBy: string;
  config: InterventionConfig;
}

/** Backwards-compatible alias */
export type ScenarioModification = Intervention;

export interface Scenario {
  id: string;
  name: string;
  description: string;
  isBaseline: boolean;
  interventions: Intervention[];
  createdAt: string;
  updatedAt: string;
}

export type SimulationStatus = 'ready' | 'in_progress' | 'running' | 'completed' | 'draft';

export interface Simulation {
  id: string;
  projectId: string;
  scenarioId: string;
  engineVersion: string;
  status: 'idle' | 'running' | 'paused' | 'completed';
  progress: number;
  currentPhase: string;
  timeOfDayMinutes: number; // 360 (06:00 IST) to 1320 (22:00 IST)
  lastRunAt: string | null;
  elapsedMs: number;
}

export type SimulationRunState = Pick<
  Simulation,
  'status' | 'progress' | 'currentPhase' | 'timeOfDayMinutes' | 'lastRunAt' | 'elapsedMs'
>;

export interface ImpactAssessment {
  projectId: string;
  scenarioId: string;
  evaluatedTimeOfDayMinutes: number;
  baselineFlows: Record<string, TrafficFlow>;
  modifiedFlows: Record<string, TrafficFlow>;
  baselineMetrics: TrafficMetrics;
  modifiedMetrics: TrafficMetrics;
  roadImpacts: RoadImpactRecord[];
  hourlySeries: HourlyTrafficPoint[];
  modalImpacts: ModalImpactRecord[];
  positiveFindings: string[];
  spilloverRisks: string[];
  recommendedMitigations: string[];
  estimatedCapexInrCrore: number;
}

export interface CityNetwork {
  cityId: string;
  cityName: string;
  state: string;
  country: string;
  authorityLabel: string;
  availability: 'Available' | 'Sample Network';
  center: Coordinate;
  zoom: number;
  pitch: number;
  bearing: number;
  bounds: [Coordinate, Coordinate];
  /** Clearly marked sample segment count until live Overpass OSM sync is connected */
  totalRoadsMapped: number;
  roads: Road[];
  intersections: Intersection[];
  busRoutes: BusRoute[];
  /** Optional Metro Rail alignment polylines for Indian transit context */
  metroAlignments?: { name: string; color: string; coordinates: Coordinate[] }[];
  contextSegments: Coordinate[][];
  waterPolygons?: Coordinate[][];
}

export type ActivePage =
  | 'command-centre'
  | 'network'
  | 'interventions'
  | 'projects'
  | 'impact'
  | 'collaborate'
  | 'settings';

export type ScenarioViewMode = 'baseline' | 'modified';
