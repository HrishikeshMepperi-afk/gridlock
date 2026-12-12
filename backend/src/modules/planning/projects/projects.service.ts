import { randomBytes } from 'node:crypto';
import { db } from '../../../db/client.js';
import { NotFoundError, ValidationError } from '../../../utils/errors.js';
import type { PlanningProject } from '../../../types/project.js';
import type { CreateProjectInput, UpdateProjectInput } from '../schemas/project.schema.js';
import type {
  ListProjectsFilters,
  PaginatedResult,
  ProjectWithBaseline,
} from '../types/planning.types.js';
import {
  defaultNetworkReferencePort,
  type INetworkReferencePort,
} from '../networkReference.port.js';
import {
  projectsRepository,
  type DbOrTx,
  type ProjectsRepository,
} from './projects.repository.js';

export interface ProjectsServiceDeps {
  repository?: ProjectsRepository;
  networkPort?: INetworkReferencePort;
  /** Optional transaction hook used by tests to verify atomic rollback if baseline creation fails */
  baselineCreator?: (
    tx: DbOrTx,
    projectId: string,
    ownerId: string | null
  ) => Promise<ProjectWithBaseline['baselineScenario']>;
}

function generateProjectCode(): string {
  const year = new Date().getFullYear();
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `GLK-${year}-${suffix}`;
}

export class ProjectsService {
  private readonly repo: ProjectsRepository;
  private readonly networkPort: INetworkReferencePort;
  private readonly baselineCreator: NonNullable<ProjectsServiceDeps['baselineCreator']>;

  constructor(deps: ProjectsServiceDeps = {}) {
    this.repo = deps.repository ?? projectsRepository;
    this.networkPort = deps.networkPort ?? defaultNetworkReferencePort;
    this.baselineCreator =
      deps.baselineCreator ??
      ((tx, projectId, ownerId) =>
        this.repo.insertBaselineScenario(tx, projectId, ownerId));
  }

  /**
   * Atomically creates a planning project and its single baseline scenario inside one DB transaction.
   * If baseline creation fails for any reason, the project insert is rolled back completely.
   */
  async createProject(input: CreateProjectInput): Promise<PlanningProject> {
    const cityExists = await this.networkPort.cityExists(input.cityId);
    if (!cityExists) {
      throw new NotFoundError('City', input.cityId);
    }

    const locality = input.locality ?? input.studyArea;
    const studyArea = input.studyArea ?? input.locality;
    if (!locality || !studyArea) {
      throw new ValidationError('Either locality or studyArea must be provided', [
        { field: 'studyArea', message: 'Provide a studyArea or locality' },
      ]);
    }

    const code = input.code ?? generateProjectCode();

    const { project, baselineScenario } = await db.transaction(async (tx) => {
      const createdProject = await this.repo.insertProject(tx, {
        ...input,
        code,
        locality,
        studyArea,
      });

      const createdBaseline = await this.baselineCreator(
        tx,
        createdProject.id,
        createdProject.ownerId
      );

      return {
        project: createdProject,
        baselineScenario: createdBaseline,
      };
    });

    return {
      ...project,
      baselineScenario,
      scenarios: [baselineScenario],
    };
  }

  async getProjectById(projectId: string): Promise<PlanningProject> {
    const project = await this.repo.findById(projectId);
    if (!project) {
      throw new NotFoundError('PlanningProject', projectId);
    }
    return project;
  }

  async listProjects(
    filters: ListProjectsFilters
  ): Promise<PaginatedResult<PlanningProject>> {
    return this.repo.list(filters);
  }

  async updateProject(
    projectId: string,
    input: UpdateProjectInput
  ): Promise<PlanningProject> {
    const updated = await this.repo.update(projectId, input);
    if (!updated) {
      throw new NotFoundError('PlanningProject', projectId);
    }
    return updated;
  }

  async deleteProject(projectId: string): Promise<{ id: string; deleted: true }> {
    const deleted = await this.repo.delete(projectId);
    if (!deleted) {
      throw new NotFoundError('PlanningProject', projectId);
    }
    return { id: projectId, deleted: true };
  }
}

export const projectsService = new ProjectsService();
