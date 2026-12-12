import type {
  Intervention,
  InterventionType,
  PlanningProject,
  ProjectStatus,
  ReviewStage,
  Scenario,
  ScenarioStatus,
  SimulationInput,
} from '../../../types/index.js';

export type SupportedPlanningInterventionType = Extract<
  InterventionType,
  'bus_lane' | 'road_closure' | 'one_way_conversion' | 'signal_timing'
>;

export interface ListProjectsFilters {
  cityId?: string;
  status?: ProjectStatus;
  reviewStage?: ReviewStage;
  search?: string;
  limit: number;
  offset: number;
}

export interface ListScenariosFilters {
  status?: ScenarioStatus;
  isBaseline?: boolean;
  limit: number;
  offset: number;
}

export interface ListInterventionsFilters {
  type?: SupportedPlanningInterventionType;
  enabled?: boolean;
  limit: number;
  offset: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface ProjectWithBaseline {
  project: PlanningProject;
  baselineScenario: Scenario;
}

/**
 * Structured read-only payload exposed to Workstream 4 (Traffic Simulation Engine).
 * Decouples simulation execution from planning database tables.
 */
export interface ScenarioSimulationPackage {
  project: {
    id: string;
    code: string;
    name: string;
    cityId: string;
    locality: string;
    studyArea: string;
    authority: string;
  };
  scenario: {
    id: string;
    name: string;
    description: string;
    isBaseline: boolean;
    status: ScenarioStatus;
    version: number;
    updatedAt: string;
  };
  baselineScenarioId: string | null;
  referencedRoadIds: string[];
  referencedIntersectionIds: string[];
  interventions: Intervention[];
  simulationInput: SimulationInput;
}

/**
 * Clean service contract that Workstream 4 (Simulation Engine) can consume
 * without importing planning repositories or Drizzle tables directly.
 */
export interface IPlanningSimulationProvider {
  getSimulationPackage(
    scenarioId: string,
    timeOfDayMinutes?: number
  ): Promise<ScenarioSimulationPackage>;
}
