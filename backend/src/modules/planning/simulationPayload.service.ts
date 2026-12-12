import { NotFoundError } from '../../utils/errors.js';
import type {
  IPlanningSimulationProvider,
  ScenarioSimulationPackage,
} from './types/planning.types.js';
import {
  projectsRepository,
  type ProjectsRepository,
} from './projects/projects.repository.js';
import {
  scenariosRepository,
  type ScenariosRepository,
} from './scenarios/scenarios.repository.js';

export interface PlanningSimulationProviderDeps {
  projectsRepo?: ProjectsRepository;
  scenariosRepo?: ScenariosRepository;
}

/**
 * Decoupled service interface for Workstream 4 (Traffic Simulation Engine).
 * Packages scenario metadata, exact scenario version, parent project context,
 * referenced road/intersection IDs, and enabled interventions into a typed SimulationInput.
 */
export class PlanningSimulationProvider implements IPlanningSimulationProvider {
  private readonly projectsRepo: ProjectsRepository;
  private readonly scenariosRepo: ScenariosRepository;

  constructor(deps: PlanningSimulationProviderDeps = {}) {
    this.projectsRepo = deps.projectsRepo ?? projectsRepository;
    this.scenariosRepo = deps.scenariosRepo ?? scenariosRepository;
  }

  async getSimulationPackage(
    scenarioId: string,
    timeOfDayMinutes = 570
  ): Promise<ScenarioSimulationPackage> {
    const scenario = await this.scenariosRepo.findById(scenarioId, true);
    if (!scenario) {
      throw new NotFoundError('Scenario', scenarioId);
    }

    const project = await this.projectsRepo.findById(scenario.projectId);
    if (!project) {
      throw new NotFoundError('PlanningProject', scenario.projectId);
    }

    const baseline = await this.scenariosRepo.findBaselineByProjectId(project.id);
    const activeInterventions = scenario.isBaseline
      ? []
      : scenario.interventions.filter((i) => i.enabled);

    const roadIds = new Set<string>();
    const intersectionIds = new Set<string>();

    for (const item of activeInterventions) {
      if (item.roadId) roadIds.add(item.roadId);
      if (item.intersectionId) intersectionIds.add(item.intersectionId);
    }

    return {
      project: {
        id: project.id,
        code: project.code,
        name: project.name,
        cityId: project.cityId,
        locality: project.locality,
        studyArea: project.studyArea,
        authority: project.authority,
      },
      scenario: {
        id: scenario.id,
        name: scenario.name,
        description: scenario.description,
        isBaseline: scenario.isBaseline,
        status: scenario.status,
        version: scenario.version,
        updatedAt: scenario.updatedAt,
      },
      baselineScenarioId: baseline?.id ?? null,
      referencedRoadIds: Array.from(roadIds),
      referencedIntersectionIds: Array.from(intersectionIds),
      interventions: activeInterventions,
      simulationInput: {
        projectId: project.id,
        scenarioId: scenario.id,
        scenarioVersion: scenario.version,
        cityId: project.cityId,
        timeOfDayMinutes,
        interventions: activeInterventions,
      },
    };
  }
}

export const planningSimulationProvider: IPlanningSimulationProvider =
  new PlanningSimulationProvider();
