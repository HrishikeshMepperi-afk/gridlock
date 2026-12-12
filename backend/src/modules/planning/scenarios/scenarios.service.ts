import { ConflictError, NotFoundError } from '../../../utils/errors.js';
import type { Scenario } from '../../../types/simulation.js';
import type { CreateScenarioInput, UpdateScenarioInput } from '../schemas/scenario.schema.js';
import type { ListScenariosFilters, PaginatedResult } from '../types/planning.types.js';
import {
  projectsRepository,
  type ProjectsRepository,
} from '../projects/projects.repository.js';
import {
  scenariosRepository,
  type ScenariosRepository,
} from './scenarios.repository.js';

export interface ScenariosServiceDeps {
  scenariosRepo?: ScenariosRepository;
  projectsRepo?: ProjectsRepository;
}

export class ScenariosService {
  private readonly scenariosRepo: ScenariosRepository;
  private readonly projectsRepo: ProjectsRepository;

  constructor(deps: ScenariosServiceDeps = {}) {
    this.scenariosRepo = deps.scenariosRepo ?? scenariosRepository;
    this.projectsRepo = deps.projectsRepo ?? projectsRepository;
  }

  async createScenario(
    projectId: string,
    input: CreateScenarioInput
  ): Promise<Scenario> {
    const project = await this.projectsRepo.findById(projectId);
    if (!project) {
      throw new NotFoundError('PlanningProject', projectId);
    }
    return this.scenariosRepo.create(projectId, input);
  }

  async getScenarioById(scenarioId: string): Promise<Scenario> {
    const scenario = await this.scenariosRepo.findById(scenarioId, true);
    if (!scenario) {
      throw new NotFoundError('Scenario', scenarioId);
    }
    return scenario;
  }

  async getScenarioInProject(
    projectId: string,
    scenarioId: string
  ): Promise<Scenario> {
    const scenario = await this.scenariosRepo.findByProjectAndId(
      projectId,
      scenarioId
    );
    if (!scenario) {
      throw new NotFoundError(
        'Scenario',
        `${scenarioId} in project ${projectId}`
      );
    }
    return scenario;
  }

  async getBaselineScenario(projectId: string): Promise<Scenario> {
    const project = await this.projectsRepo.findById(projectId);
    if (!project) {
      throw new NotFoundError('PlanningProject', projectId);
    }
    const baseline = await this.scenariosRepo.findBaselineByProjectId(projectId);
    if (!baseline) {
      throw new NotFoundError('Baseline scenario for project', projectId);
    }
    return baseline;
  }

  async listProjectScenarios(
    projectId: string,
    filters: ListScenariosFilters
  ): Promise<PaginatedResult<Scenario>> {
    const project = await this.projectsRepo.findById(projectId);
    if (!project) {
      throw new NotFoundError('PlanningProject', projectId);
    }
    return this.scenariosRepo.listByProject(projectId, filters);
  }

  async updateScenario(
    scenarioId: string,
    input: UpdateScenarioInput
  ): Promise<Scenario> {
    const existing = await this.scenariosRepo.findById(scenarioId, false);
    if (!existing) {
      throw new NotFoundError('Scenario', scenarioId);
    }

    if (existing.status === 'archived') {
      throw new ConflictError('Archived scenarios cannot be modified');
    }

    if (existing.isBaseline && input.status === 'archived') {
      throw new ConflictError('Baseline scenarios cannot be archived');
    }

    const updated = await this.scenariosRepo.update(scenarioId, input);
    if (!updated) {
      throw new NotFoundError('Scenario', scenarioId);
    }
    return updated;
  }

  async deleteScenario(scenarioId: string): Promise<{ id: string; deleted: true }> {
    const existing = await this.scenariosRepo.findById(scenarioId, false);
    if (!existing) {
      throw new NotFoundError('Scenario', scenarioId);
    }

    if (existing.isBaseline) {
      throw new ConflictError('Baseline scenarios cannot be deleted');
    }

    const deleted = await this.scenariosRepo.delete(scenarioId);
    if (!deleted) {
      throw new NotFoundError('Scenario', scenarioId);
    }
    return { id: scenarioId, deleted: true };
  }
}

export const scenariosService = new ScenariosService();
