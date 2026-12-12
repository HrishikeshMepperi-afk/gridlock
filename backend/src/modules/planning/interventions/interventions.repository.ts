import { and, count, desc, eq, type SQL } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import { interventions } from '../../../db/schema/planning.js';
import type {
  Intervention,
  InterventionConfig,
  InterventionType,
} from '../../../types/simulation.js';
import type {
  ListInterventionsFilters,
  PaginatedResult,
} from '../types/planning.types.js';
import { handlePlanningDbError } from '../dbErrors.js';
import { mapInterventionRow } from '../scenarios/scenarios.repository.js';
import type { DbOrTx } from '../projects/projects.repository.js';

export interface InsertInterventionRecord {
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
}

export interface UpdateInterventionRecord {
  targetName?: string;
  roadId?: string | null;
  intersectionId?: string | null;
  label?: string;
  summary?: string;
  enabled?: boolean;
  estimatedCostInrLakhs?: number;
  config?: InterventionConfig;
}

export class InterventionsRepository {
  async insert(
    executor: DbOrTx,
    record: InsertInterventionRecord
  ): Promise<Intervention> {
    try {
      const [row] = await executor
        .insert(interventions)
        .values({
          scenarioId: record.scenarioId,
          targetType: record.targetType,
          roadId: record.roadId,
          intersectionId: record.intersectionId,
          targetName: record.targetName,
          type: record.type,
          label: record.label,
          summary: record.summary,
          enabled: record.enabled,
          estimatedCostInrLakhs: record.estimatedCostInrLakhs,
          config: record.config,
          createdById: record.createdById,
        })
        .returning();
      return mapInterventionRow(row);
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async findById(interventionId: string): Promise<Intervention | null> {
    try {
      const [row] = await db
        .select()
        .from(interventions)
        .where(eq(interventions.id, interventionId))
        .limit(1);
      return row ? mapInterventionRow(row) : null;
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async listByScenario(
    scenarioId: string,
    filters: ListInterventionsFilters
  ): Promise<PaginatedResult<Intervention>> {
    try {
      const conditions: SQL[] = [eq(interventions.scenarioId, scenarioId)];
      if (filters.type) {
        conditions.push(eq(interventions.type, filters.type));
      }
      if (filters.enabled !== undefined) {
        conditions.push(eq(interventions.enabled, filters.enabled));
      }

      const whereClause = and(...conditions);

      const [{ total }] = await db
        .select({ total: count() })
        .from(interventions)
        .where(whereClause);

      const rows = await db
        .select()
        .from(interventions)
        .where(whereClause)
        .orderBy(desc(interventions.createdAt))
        .limit(filters.limit)
        .offset(filters.offset);

      return {
        items: rows.map(mapInterventionRow),
        total: Number(total),
        limit: filters.limit,
        offset: filters.offset,
      };
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async update(
    executor: DbOrTx,
    interventionId: string,
    patch: UpdateInterventionRecord
  ): Promise<Intervention | null> {
    try {
      const [row] = await executor
        .update(interventions)
        .set({
          ...(patch.targetName !== undefined ? { targetName: patch.targetName } : {}),
          ...(patch.roadId !== undefined ? { roadId: patch.roadId } : {}),
          ...(patch.intersectionId !== undefined
            ? { intersectionId: patch.intersectionId }
            : {}),
          ...(patch.label !== undefined ? { label: patch.label } : {}),
          ...(patch.summary !== undefined ? { summary: patch.summary } : {}),
          ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
          ...(patch.estimatedCostInrLakhs !== undefined
            ? { estimatedCostInrLakhs: patch.estimatedCostInrLakhs }
            : {}),
          ...(patch.config !== undefined ? { config: patch.config } : {}),
          updatedAt: new Date(),
        })
        .where(eq(interventions.id, interventionId))
        .returning();

      return row ? mapInterventionRow(row) : null;
    } catch (err) {
      handlePlanningDbError(err);
    }
  }

  async delete(executor: DbOrTx, interventionId: string): Promise<boolean> {
    try {
      const deleted = await executor
        .delete(interventions)
        .where(eq(interventions.id, interventionId))
        .returning({ id: interventions.id });
      return deleted.length > 0;
    } catch (err) {
      handlePlanningDbError(err);
    }
  }
}

export const interventionsRepository = new InterventionsRepository();
