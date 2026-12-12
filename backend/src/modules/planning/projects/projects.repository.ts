import { and, count, desc, eq, ilike, or, type SQL } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import { planningProjects, scenarios } from '../../../db/schema/planning.js';
import type { PlanningProject, ProjectStatus, ReviewStage } from '../../../types/project.js';
import type { Scenario, ScenarioStatus } from '../../../types/simulation.js';
import type { CreateProjectInput, UpdateProjectInput } from '../schemas/project.schema.js';
import type { ListProjectsFilters, PaginatedResult } from '../types/planning.types.js';
import { handlePlanningDbError } from '../dbErrors.js';

export type DbOrTx = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export function mapProjectRow(
  row: typeof planningProjects.$inferSelect,
  baselineScenario?: Scenario,
  projectScenarios?: Scenario[]
): PlanningProject {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    interventionSummary: row.interventionSummary,
    cityId: row.cityId,
    ownerId: row.ownerId,
    locality: row.locality,
    studyArea: row.studyArea,
    authority: row.authority,
    status: row.status as ProjectStatus,
    reviewStage: row.reviewStage as ReviewStage,
    tags: row.tags ?? [],
    ...(baselineScenario ? { baselineScenario } : {}),
    ...(projectScenarios ? { scenarios: projectScenarios } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapScenarioRowBasic(
  row: typeof scenarios.$inferSelect
): Scenario {
  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    description: row.description,
    isBaseline: row.isBaseline,
    isActive: row.isActive,
    status: row.status as ScenarioStatus,
    version: row.version,
    interventions: [],
    createdById: row.createdById,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class ProjectsRepository {
  async insertProject(
    executor: DbOrTx,
    input: CreateProjectInput & { code: string; locality: string; studyArea: string }
  ): Promise<PlanningProject> {
    try {
      const [row] = await executor
        .insert(planningProjects)
        .values({
          code: input.code,
          name: input.name,
          description: input.description,
          interventionSummary: input.interventionSummary,
          cityId: input.cityId,
          ownerId: input.ownerId ?? null,
          locality: input.locality,
          studyArea: input.studyArea,
          authority: input.authority,
          status: input.status,
          reviewStage: input.reviewStage,
          tags: input.tags,
        })
        .returning();
      return mapProjectRow(row);
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async insertBaselineScenario(
    executor: DbOrTx,
    projectId: string,
    ownerId: string | null
  ): Promise<Scenario> {
    try {
      const [row] = await executor
        .insert(scenarios)
        .values({
          projectId,
          name: 'Observed Baseline',
          description:
            'Automatically generated baseline scenario representing existing road network conditions with no proposed interventions.',
          isBaseline: true,
          isActive: true,
          status: 'ready',
          version: 1,
          createdById: ownerId,
        })
        .returning();
      return mapScenarioRowBasic(row);
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async findById(projectId: string): Promise<PlanningProject | null> {
    try {
      const [row] = await db
        .select()
        .from(planningProjects)
        .where(eq(planningProjects.id, projectId))
        .limit(1);
      if (!row) return null;

      const scenarioRows = await db
        .select()
        .from(scenarios)
        .where(eq(scenarios.projectId, projectId))
        .orderBy(desc(scenarios.isBaseline), desc(scenarios.createdAt));

      const mappedScenarios = scenarioRows.map(mapScenarioRowBasic);
      const baseline = mappedScenarios.find((s) => s.isBaseline);

      return mapProjectRow(row, baseline, mappedScenarios);
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async list(filters: ListProjectsFilters): Promise<PaginatedResult<PlanningProject>> {
    try {
      const conditions: SQL[] = [];
      if (filters.cityId) {
        conditions.push(eq(planningProjects.cityId, filters.cityId));
      }
      if (filters.status) {
        conditions.push(eq(planningProjects.status, filters.status));
      }
      if (filters.reviewStage) {
        conditions.push(eq(planningProjects.reviewStage, filters.reviewStage));
      }
      if (filters.search) {
        const pattern = `%${filters.search}%`;
        const searchCondition = or(
          ilike(planningProjects.name, pattern),
          ilike(planningProjects.locality, pattern),
          ilike(planningProjects.studyArea, pattern),
          ilike(planningProjects.code, pattern)
        );
        if (searchCondition) conditions.push(searchCondition);
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [{ total }] = await db
        .select({ total: count() })
        .from(planningProjects)
        .where(whereClause);

      const rows = await db
        .select()
        .from(planningProjects)
        .where(whereClause)
        .orderBy(desc(planningProjects.updatedAt))
        .limit(filters.limit)
        .offset(filters.offset);

      return {
        items: rows.map((row) => mapProjectRow(row)),
        total: Number(total),
        limit: filters.limit,
        offset: filters.offset,
      };
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async update(
    projectId: string,
    input: UpdateProjectInput
  ): Promise<PlanningProject | null> {
    try {
      const [row] = await db
        .update(planningProjects)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.interventionSummary !== undefined
            ? { interventionSummary: input.interventionSummary }
            : {}),
          ...(input.locality !== undefined ? { locality: input.locality } : {}),
          ...(input.studyArea !== undefined ? { studyArea: input.studyArea } : {}),
          ...(input.authority !== undefined ? { authority: input.authority } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.reviewStage !== undefined ? { reviewStage: input.reviewStage } : {}),
          ...(input.tags !== undefined ? { tags: input.tags } : {}),
          updatedAt: new Date(),
        })
        .where(eq(planningProjects.id, projectId))
        .returning();

      return row ? mapProjectRow(row) : null;
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async delete(projectId: string): Promise<boolean> {
    try {
      const deleted = await db
        .delete(planningProjects)
        .where(eq(planningProjects.id, projectId))
        .returning({ id: planningProjects.id });
      return deleted.length > 0;
    } catch (err) {
      handlePlanningDbError(err);
    }
  }
}

export const projectsRepository = new ProjectsRepository();
