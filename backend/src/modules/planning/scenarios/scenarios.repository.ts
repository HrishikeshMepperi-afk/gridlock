import { and, count, desc, eq, sql, type SQL } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import { interventions, scenarios } from '../../../db/schema/planning.js';
import type {
  Intervention,
  InterventionType,
  Scenario,
  ScenarioStatus,
} from '../../../types/simulation.js';
import type { CreateScenarioInput, UpdateScenarioInput } from '../schemas/scenario.schema.js';
import type { ListScenariosFilters, PaginatedResult } from '../types/planning.types.js';
import { handlePlanningDbError } from '../dbErrors.js';
import type { DbOrTx } from '../projects/projects.repository.js';

export function mapInterventionRow(
  row: typeof interventions.$inferSelect
): Intervention {
  return {
    id: row.id,
    scenarioId: row.scenarioId,
    targetType: row.targetType as 'road' | 'intersection',
    roadId: row.roadId,
    intersectionId: row.intersectionId,
    targetName: row.targetName,
    type: row.type as InterventionType,
    label: row.label,
    summary: row.summary,
    enabled: row.enabled,
    estimatedCostInrLakhs: row.estimatedCostInrLakhs,
    config: row.config,
    createdById: row.createdById,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapScenarioRow(
  row: typeof scenarios.$inferSelect,
  scenarioInterventions: Intervention[] = []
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
    interventions: scenarioInterventions,
    createdById: row.createdById,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class ScenariosRepository {
  async create(projectId: string, input: CreateScenarioInput): Promise<Scenario> {
    try {
      const [row] = await db
        .insert(scenarios)
        .values({
          projectId,
          name: input.name,
          description: input.description,
          isBaseline: false,
          isActive: input.isActive,
          status: input.status,
          version: 1,
          createdById: input.createdById ?? null,
        })
        .returning();
      return mapScenarioRow(row, []);
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async findById(
    scenarioId: string,
    includeInterventions = true
  ): Promise<Scenario | null> {
    try {
      const [row] = await db
        .select()
        .from(scenarios)
        .where(eq(scenarios.id, scenarioId))
        .limit(1);
      if (!row) return null;

      if (!includeInterventions) {
        return mapScenarioRow(row, []);
      }

      const intRows = await db
        .select()
        .from(interventions)
        .where(eq(interventions.scenarioId, scenarioId))
        .orderBy(desc(interventions.createdAt));

      return mapScenarioRow(row, intRows.map(mapInterventionRow));
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async findByProjectAndId(
    projectId: string,
    scenarioId: string
  ): Promise<Scenario | null> {
    try {
      const [row] = await db
        .select()
        .from(scenarios)
        .where(and(eq(scenarios.id, scenarioId), eq(scenarios.projectId, projectId)))
        .limit(1);
      if (!row) return null;

      const intRows = await db
        .select()
        .from(interventions)
        .where(eq(interventions.scenarioId, scenarioId))
        .orderBy(desc(interventions.createdAt));

      return mapScenarioRow(row, intRows.map(mapInterventionRow));
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async findBaselineByProjectId(projectId: string): Promise<Scenario | null> {
    try {
      const [row] = await db
        .select()
        .from(scenarios)
        .where(and(eq(scenarios.projectId, projectId), eq(scenarios.isBaseline, true)))
        .limit(1);
      return row ? mapScenarioRow(row, []) : null;
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async listByProject(
    projectId: string,
    filters: ListScenariosFilters
  ): Promise<PaginatedResult<Scenario>> {
    try {
      const conditions: SQL[] = [eq(scenarios.projectId, projectId)];
      if (filters.status) {
        conditions.push(eq(scenarios.status, filters.status));
      }
      if (filters.isBaseline !== undefined) {
        conditions.push(eq(scenarios.isBaseline, filters.isBaseline));
      }

      const whereClause = and(...conditions);

      const [{ total }] = await db
        .select({ total: count() })
        .from(scenarios)
        .where(whereClause);

      const rows = await db
        .select()
        .from(scenarios)
        .where(whereClause)
        .orderBy(desc(scenarios.isBaseline), desc(scenarios.updatedAt))
        .limit(filters.limit)
        .offset(filters.offset);

      return {
        items: rows.map((row) => mapScenarioRow(row, [])),
        total: Number(total),
        limit: filters.limit,
        offset: filters.offset,
      };
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async update(
    scenarioId: string,
    input: UpdateScenarioInput
  ): Promise<Scenario | null> {
    try {
      const [row] = await db
        .update(scenarios)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          version: sql`${scenarios.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(scenarios.id, scenarioId))
        .returning();

      if (!row) return null;

      const intRows = await db
        .select()
        .from(interventions)
        .where(eq(interventions.scenarioId, scenarioId))
        .orderBy(desc(interventions.createdAt));

      return mapScenarioRow(row, intRows.map(mapInterventionRow));
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async bumpVersion(executor: DbOrTx, scenarioId: string): Promise<void> {
    try {
      await executor
        .update(scenarios)
        .set({
          version: sql`${scenarios.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(scenarios.id, scenarioId));
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async delete(scenarioId: string): Promise<boolean> {
    try {
      const deleted = await db
        .delete(scenarios)
        .where(eq(scenarios.id, scenarioId))
        .returning({ id: scenarios.id });
      return deleted.length > 0;
    } catch (err) {
      handlePlanningDbError(err);
    }
  }
}

export const scenariosRepository = new ScenariosRepository();
