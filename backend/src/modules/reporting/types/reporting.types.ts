import type { Intersection, Road, TrafficFlow } from '../../../types/network.js';
import type {
  CapexEstimate,
  ImpactAssessment,
  Intervention,
  SimulationInput,
  SimulationResult,
  TrafficMetrics,
} from '../../../types/simulation.js';
import type { PlanningReport, ReportFormat } from '../../../types/project.js';

export interface GenerateImpactAssessmentInput {
  projectId: string;
  baselineScenarioId: string;
  proposedScenarioId: string;
  baselineSimulationId: string;
  proposedSimulationId: string;
  capexAssumptionVersion?: string;
  customUnitCosts?: Partial<CapexUnitCostSchedule>;
}

export interface LoadedSimulationRun {
  id: string;
  projectId: string;
  scenarioId: string;
  engineVersion: string;
  status: string;
  timeOfDayMinutes: number;
  inputConfig: SimulationInput | null;
  completedAt: string | null;
}

export interface LoadedScenarioRecord {
  id: string;
  projectId: string;
  name: string;
  description: string;
  isBaseline: boolean;
  status: string;
  version: number;
}

export interface LoadedProjectContext {
  id: string;
  code: string;
  name: string;
  description: string;
  cityId: string;
  cityName: string;
  cityState: string;
  locality: string;
  studyArea: string;
  authority: string;
}

export interface AssessmentComputationContext {
  project: LoadedProjectContext;
  baselineScenario: LoadedScenarioRecord;
  proposedScenario: LoadedScenarioRecord;
  baselineSimulation: LoadedSimulationRun;
  proposedSimulation: LoadedSimulationRun;
  baselineResult: SimulationResult;
  proposedResult: SimulationResult;
  roads: Road[];
  intersections: Intersection[];
  interventions: Intervention[];
}

export interface CapexUnitCostSchedule {
  version: string;
  description: string;
  lowMultiplier: number;
  highMultiplier: number;
  annualOpexPctOfCapex: number;
  busLane: {
    thermoplasticMarkingPerKmInr: number;
    signageAndGantryPerKmInr: number;
    laneSeparatorPerKmInr: number;
    junctionModificationPerKmInr: number;
    civilRehabilitationPerKmInr: number;
  };
  roadClosure: {
    signageSetInr: number;
    removableBarriersPerUnitInr: number;
    defaultBarrierCount: number;
    accessModificationLumpSumInr: number;
    trafficManagementPlanInr: number;
  };
  oneWayConversion: {
    regulatorySignagePerKmInr: number;
    laneMarkingPerKmInr: number;
    junctionChannelizationPerKmInr: number;
    trafficManagementLumpSumInr: number;
  };
  signalTiming: {
    controllerUpgradeInr: number;
    signalHeadHardwareInr: number;
    tspTransponderHardwareInr: number;
    installationAndConfigInr: number;
    testingAndCommissioningInr: number;
  };
  genericFallback: {
    perKmRoadWorkInr: number;
    perJunctionWorkInr: number;
  };
}

export interface CapexCalculationInput {
  interventions: readonly Intervention[];
  roadsById: ReadonlyMap<string, Road>;
  intersectionsById: ReadonlyMap<string, Intersection>;
  schedule?: CapexUnitCostSchedule;
}

export interface GenerateReportInput {
  assessmentId: string;
  title?: string;
  format: Extract<ReportFormat, 'pdf' | 'json'>;
  generatedById?: string | null;
}

export interface ReportExportContext {
  project: LoadedProjectContext;
  baselineScenario: LoadedScenarioRecord;
  proposedScenario: LoadedScenarioRecord;
  interventions: Intervention[];
  assessment: ImpactAssessment;
  reportTitle: string;
  reportId: string;
  generatedAtIso: string;
}

export interface JsonReportDocument {
  schemaVersion: string;
  reportId: string;
  generatedAt: string;
  disclaimer: string;
  project: LoadedProjectContext;
  scenarios: {
    baseline: LoadedScenarioRecord;
    proposed: LoadedScenarioRecord;
  };
  interventions: Intervention[];
  assessment: ImpactAssessment;
}

export interface StoredReportRecord extends PlanningReport {
  storagePath: string | null;
  payload: Record<string, unknown> | null;
}

export interface PaginatedReportingResult<T> {
  items: T[];
  total: number;
}

export type { CapexEstimate, ImpactAssessment, TrafficFlow, TrafficMetrics };
