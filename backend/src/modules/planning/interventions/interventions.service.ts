import { db } from '../../../db/client.js';
import {
  ConflictError,
  NotFoundError,
} from '../../../utils/errors.js';
import type { Intervention } from '../../../types/simulation.js';
import type {
  CreateInterventionInput,
  UpdateInterventionInput,
} from '../schemas/intervention.schema.js';
import type {
  ListInterventionsFilters,
  PaginatedResult,
  SupportedPlanningInterventionType,
} from '../types/planning.types.js';
import {
  defaultNetworkReferencePort,
  type INetworkReferencePort,
} from '../networkReference.port.js';
import {
  projectsRepository,
  type ProjectsRepository,
} from '../projects/projects.repository.js';
import {
  scenariosRepository,
  type ScenariosRepository,
} from '../scenarios/scenarios.repository.js';
import { validateInterventionConfigForType } from '../validators/intervention.validator.js';
import {
  interventionsRepository,
  type InterventionsRepository,
} from './interventions.repository.js';

export interface InterventionsServiceDeps {
  interventionsRepo?: InterventionsRepository;
  scenariosRepo?: ScenariosRepository;
  projectsRepo?: ProjectsRepository;
  networkPort?: INetworkReferencePort;
}

export class InterventionsService {
  private readonly interventionsRepo: InterventionsRepository;
  private readonly scenariosRepo: ScenariosRepository;
  private readonly projectsRepo: ProjectsRepository;
  private readonly networkPort: INetworkReferencePort;

  constructor(deps: InterventionsServiceDeps = {}) {
    this.interventionsRepo = deps.interventionsRepo ?? interventionsRepository;
    this.scenariosRepo = deps.scenariosRepo ?? scenariosRepository;
    this.projectsRepo = deps.projectsRepo ?? projectsRepository;
    this.networkPort = deps.networkPort ?? defaultNetworkReferencePort;
  }

  private assertScenarioEditable(scenario: {
    id: string;
    isBaseline: boolean;
    status: string;
  }): void {
    if (scenario.isBaseline) {
      throw new ConflictError(
        'Baseline scenarios cannot contain or modify proposed interventions'
      );
    }
    if (scenario.status === 'archived') {
      throw new ConflictError('Archived scenarios cannot be modified');
    }
  }

  private async resolveNetworkTarget(
    type: SupportedPlanningInterventionType,
    config: Record<string, unknown>,
    cityId: string,
    explicitTargetName?: string
  ): Promise<{
    targetType: 'road' | 'intersection';
    roadId: string | null;
    intersectionId: string | null;
    targetName: string;
  }> {
    if (type === 'signal_timing') {
      const intersectionId = String(config.intersectionId);
      const junction = await this.networkPort.findIntersectionInCity(
        intersectionId,
        cityId
      );
      if (!junction) {
        throw new NotFoundError(
          'Intersection in project city',
          intersectionId
        );
      }
      return {
        targetType: 'intersection',
        roadId: null,
        intersectionId: junction.id,
        targetName: explicitTargetName ?? junction.name,
      };
    }

    const roadId = String(config.roadId);
    const road = await this.networkPort.findRoadInCity(roadId, cityId);
    if (!road) {
      throw new NotFoundError('Road in project city', roadId);
    }
    return {
      targetType: 'road',
      roadId: road.id,
      intersectionId: null,
      targetName: explicitTargetName ?? road.name,
    };
  }

  async createIntervention(
    scenarioId: string,
    input: CreateInterventionInput
  ): Promise<Intervention> {
    const scenario = await this.scenariosRepo.findById(scenarioId, false);
    if (!scenario) {
      throw new NotFoundError('Scenario', scenarioId);
    }

    if (input.projectId && input.projectId !== scenario.projectId) {
      throw new ConflictError(
        'Cannot attach intervention: scenario does not belong to the specified project'
      );
    }

    this.assertScenarioEditable(scenario);

    const project = await this.projectsRepo.findById(scenario.projectId);
    if (!project) {
      throw new NotFoundError('PlanningProject', scenario.projectId);
    }

    const target = await this.resolveNetworkTarget(
      input.type,
      input.config as Record<string, unknown>,
      project.cityId,
      input.targetName
    );

    const enabled =
      input.type === 'bus_lane' ? input.config.enabled : input.enabled;

    return db.transaction(async (tx) => {
      const created = await this.interventionsRepo.insert(tx, {
        scenarioId,
        targetType: target.targetType,
        roadId: target.roadId,
        intersectionId: target.intersectionId,
        targetName: target.targetName,
        type: input.type,
        label: input.label,
        summary: input.summary,
        enabled,
        estimatedCostInrLakhs: input.estimatedCostInrLakhs,
        config: input.config,
        createdById: input.createdById ?? null,
      });

      await this.scenariosRepo.bumpVersion(tx, scenarioId);
      return created;
    });
  }

  async listByScenario(
    scenarioId: string,
    filters: ListInterventionsFilters
  ): Promise<PaginatedResult<Intervention>> {
    const scenario = await this.scenariosRepo.findById(scenarioId, false);
    if (!scenario) {
      throw new NotFoundError('Scenario', scenarioId);
    }
    return this.interventionsRepo.listByScenario(scenarioId, filters);
  }

  async getInterventionById(interventionId: string): Promise<Intervention> {
    const item = await this.interventionsRepo.findById(interventionId);
    if (!item) {
      throw new NotFoundError('Intervention', interventionId);
    }
    return item;
  }

  async updateIntervention(
    interventionId: string,
    input: UpdateInterventionInput
  ): Promise<Intervention> {
    const existing = await this.interventionsRepo.findById(interventionId);
    if (!existing) {
      throw new NotFoundError('Intervention', interventionId);
    }

    const scenario = await this.scenariosRepo.findById(existing.scenarioId, false);
    if (!scenario) {
      throw new NotFoundError('Scenario', existing.scenarioId);
    }

    this.assertScenarioEditable(scenario);

    let validatedConfig = existing.config;
    let roadId = existing.roadId;
    let intersectionId = existing.intersectionId;
    let targetName = input.targetName ?? existing.targetName;

    if (input.config !== undefined) {
      const project = await this.projectsRepo.findById(scenario.projectId);
      if (!project) {
        throw new NotFoundError('PlanningProject', scenario.projectId);
      }

      const parsedConfig = validateInterventionConfigForType(
        existing.type as SupportedPlanningInterventionType,
        input.config
      );
      const target = await this.resolveNetworkTarget(
        existing.type as SupportedPlanningInterventionType,
        parsedConfig as Record<string, unknown>,
        project.cityId,
        input.targetName
      );
      validatedConfig = parsedConfig;
      roadId = target.roadId;
      intersectionId = target.intersectionId;
      targetName = target.targetName;
    }

    return db.transaction(async (tx) => {
      const updated = await this.interventionsRepo.update(tx, interventionId, {
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.summary !== undefined ? { summary: input.summary } : {}),
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        ...(input.estimatedCostInrLakhs !== undefined
          ? { estimatedCostInrLakhs: input.estimatedCostInrLakhs }
          : {}),
        ...(input.config !== undefined
          ? { config: validatedConfig, roadId, intersectionId, targetName }
          : input.targetName !== undefined
            ? { targetName }
            : {}),
      });

      if (!updated) {
        throw new NotFoundError('Intervention', interventionId);
      }

      await this.scenariosRepo.bumpVersion(tx, existing.scenarioId);
      return updated;
    });
  }

  async deleteIntervention(
    interventionId: string
  ): Promise<{ id: string; deleted: true }> {
    const existing = await this.interventionsRepo.findById(interventionId);
    if (!existing) {
      throw new NotFoundError('Intervention', interventionId);
    }

    const scenario = await this.scenariosRepo.findById(existing.scenarioId, false);
    if (!scenario) {
      throw new NotFoundError('Scenario', existing.scenarioId);
    }

    this.assertScenarioEditable(scenario);

    return db.transaction(async (tx) => {
      const deleted = await this.interventionsRepo.delete(tx, interventionId);
      if (!deleted) {
        throw new NotFoundError('Intervention', interventionId);
      }
      await this.scenariosRepo.bumpVersion(tx, existing.scenarioId);
      return { id: interventionId, deleted: true };
    });
  }
}

export const interventionsService = new InterventionsService();
