import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import {
  cities,
  impactAssessments,
  interventions,
  planningProjects,
  planningReports,
  scenarios,
} from '../../../db/schema/index.js';
import type { ReportFormat, ReportStatus } from '../../../types/project.js';
import type { InterventionType } from '../../../types/simulation.js';
import { AppError, DatabaseError, NotFoundError } from '../../../utils/errors.js';
import type {
  LoadedProjectContext,
  LoadedScenarioRecord,
  PaginatedReportingResult,
  ReportExportContext,
  StoredReportRecord,
} from '../types/reporting.types.js';
import { assessmentRepository } from '../assessment/assessment.repository.js';

function wrapDbError(err: unknown, context: string): never {
  if (err instanceof AppError) throw err;
  const msg = err instanceof Error ? err.message : 'Unknown database error';
  throw new DatabaseError(`${context}: ${msg}`);
}

function mapReportRow(
  row: typeof planningReports.$inferSelect
): StoredReportRecord {
  return {
    id: row.id,
    projectId: row.projectId,
    assessmentId: row.assessmentId,
    generatedById: row.generatedById,
    title: row.title,
    format: row.format as ReportFormat,
    status: row.status as ReportStatus,
    reportVersion: row.reportVersion,
    schemaVersion: row.schemaVersion,
    mimeType: row.mimeType,
    fileName: row.fileName,
    byteSize: row.byteSize,
    summary: row.summary,
    storageUrl: row.storageUrl,
    storagePath: row.storagePath,
    payload: row.payload ?? null,
    capexAssumptionVersion: row.capexAssumptionVersion,
    generatedAt: row.generatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class ReportsRepository {
  async loadExportContextForAssessment(
    assessmentId: string
  ): Promise<Omit<ReportExportContext, 'reportId' | 'reportTitle' | 'generatedAtIso'>> {
    try {
      const assessment = await assessmentRepository.findById(assessmentId);
      if (!assessment) {
        throw new NotFoundError('Impact assessment', assessmentId);
      }

      const [projectRow] = await db
        .select({
          id: planningProjects.id,
          code: planningProjects.code,
          name: planningProjects.name,
          description: planningProjects.description,
          cityId: planningProjects.cityId,
          locality: planningProjects.locality,
          studyArea: planningProjects.studyArea,
          authority: planningProjects.authority,
          cityName: cities.name,
          cityState: cities.state,
        })
        .from(planningProjects)
        .innerJoin(cities, eq(planningProjects.cityId, cities.id))
        .where(eq(planningProjects.id, assessment.projectId))
        .limit(1);

      if (!projectRow) {
        throw new NotFoundError('Planning project', assessment.projectId);
      }

      const [baseRows, propRows, interventionRows] = await Promise.all([
        db
          .select()
          .from(scenarios)
          .where(eq(scenarios.id, assessment.baselineScenarioId))
          .limit(1),
        db
          .select()
          .from(scenarios)
          .where(eq(scenarios.id, assessment.proposedScenarioId))
          .limit(1),
        db
          .select()
          .from(interventions)
          .where(eq(interventions.scenarioId, assessment.proposedScenarioId)),
      ]);

      const baseRow = baseRows[0];
      const propRow = propRows[0];
      if (!baseRow) {
        throw new NotFoundError('Baseline scenario', assessment.baselineScenarioId);
      }
      if (!propRow) {
        throw new NotFoundError('Proposed scenario', assessment.proposedScenarioId);
      }

      const project: LoadedProjectContext = {
        id: projectRow.id,
        code: projectRow.code,
        name: projectRow.name,
        description: projectRow.description,
        cityId: projectRow.cityId,
        cityName: projectRow.cityName,
        cityState: projectRow.cityState,
        locality: projectRow.locality,
        studyArea: projectRow.studyArea || projectRow.locality,
        authority: projectRow.authority,
      };

      const baselineScenario: LoadedScenarioRecord = {
        id: baseRow.id,
        projectId: baseRow.projectId,
        name: baseRow.name,
        description: baseRow.description,
        isBaseline: baseRow.isBaseline,
        status: baseRow.status,
        version: baseRow.version,
      };

      const proposedScenario: LoadedScenarioRecord = {
        id: propRow.id,
        projectId: propRow.projectId,
        name: propRow.name,
        description: propRow.description,
        isBaseline: propRow.isBaseline,
        status: propRow.status,
        version: propRow.version,
      };

      return {
        project,
        baselineScenario,
        proposedScenario,
        assessment,
        interventions: interventionRows.map((m) => ({
          id: m.id,
          scenarioId: m.scenarioId,
          targetType: m.targetType as 'road' | 'intersection',
          roadId: m.roadId,
          intersectionId: m.intersectionId,
          targetName: m.targetName,
          type: m.type as InterventionType,
          label: m.label,
          summary: m.summary,
          enabled: m.enabled,
          estimatedCostInrLakhs: m.estimatedCostInrLakhs,
          config: m.config,
          createdById: m.createdById,
          createdAt: m.createdAt.toISOString(),
          updatedAt: m.updatedAt.toISOString(),
        })),
      };
    } catch (err) {
      wrapDbError(err, 'Failed to load export context for impact assessment');
    }
  }

  async createReport(params: {
    id: string;
    projectId: string;
    assessmentId: string;
    generatedById?: string | null;
    title: string;
    format: Extract<ReportFormat, 'pdf' | 'json'>;
    schemaVersion: string;
    mimeType: string;
    fileName: string;
    byteSize: number;
    summary: string;
    payload: Record<string, unknown> | null;
    storagePath: string;
    storageUrl: string;
    capexAssumptionVersion: string;
    generatedAt: Date;
  }): Promise<StoredReportRecord> {
    try {
      return await db.transaction(async (tx) => {
        const [verRow] = await tx
          .select({
            maxVer: sql<number>`COALESCE(MAX(${planningReports.reportVersion}), 0)::int`,
          })
          .from(planningReports)
          .where(
            and(
              eq(planningReports.assessmentId, params.assessmentId),
              eq(planningReports.format, params.format)
            )
          );

        const nextVersion = (verRow?.maxVer ?? 0) + 1;

        const [inserted] = await tx
          .insert(planningReports)
          .values({
            id: params.id,
            projectId: params.projectId,
            assessmentId: params.assessmentId,
            generatedById: params.generatedById ?? null,
            title: params.title,
            format: params.format,
            status: 'completed',
            reportVersion: nextVersion,
            schemaVersion: params.schemaVersion,
            mimeType: params.mimeType,
            fileName: params.fileName,
            byteSize: params.byteSize,
            summary: params.summary,
            payload: params.payload,
            storagePath: params.storagePath,
            storageUrl: params.storageUrl,
            capexAssumptionVersion: params.capexAssumptionVersion,
            generatedAt: params.generatedAt,
            createdAt: params.generatedAt,
            updatedAt: params.generatedAt,
          })
          .returning();

        if (!inserted) {
          throw new DatabaseError('Insert into planning_reports returned no row');
        }
        return mapReportRow(inserted);
      });
    } catch (err) {
      wrapDbError(err, 'Failed to save planning report');
    }
  }

  async findById(reportId: string): Promise<StoredReportRecord | null> {
    try {
      const [row] = await db
        .select()
        .from(planningReports)
        .where(eq(planningReports.id, reportId))
        .limit(1);
      return row ? mapReportRow(row) : null;
    } catch (err) {
      wrapDbError(err, 'Failed to fetch planning report');
    }
  }

  async list(options: {
    limit: number;
    offset: number;
    projectId?: string;
    assessmentId?: string;
    format?: 'pdf' | 'json';
  }): Promise<PaginatedReportingResult<StoredReportRecord>> {
    try {
      const conditions: SQL[] = [];
      if (options.projectId) {
        conditions.push(eq(planningReports.projectId, options.projectId));
      }
      if (options.assessmentId) {
        conditions.push(eq(planningReports.assessmentId, options.assessmentId));
      }
      if (options.format) {
        conditions.push(eq(planningReports.format, options.format));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [rows, countRows] = await Promise.all([
        db
          .select()
          .from(planningReports)
          .where(whereClause)
          .orderBy(desc(planningReports.generatedAt), desc(planningReports.createdAt))
          .limit(options.limit)
          .offset(options.offset),
        db
          .select({ total: sql<number>`COUNT(*)::int` })
          .from(planningReports)
          .where(whereClause),
      ]);

      return {
        items: rows.map(mapReportRow),
        total: countRows[0]?.total ?? 0,
      };
    } catch (err) {
      wrapDbError(err, 'Failed to list planning reports');
    }
  }

  async assessmentExists(assessmentId: string): Promise<boolean> {
    try {
      const [row] = await db
        .select({ id: impactAssessments.id })
        .from(impactAssessments)
        .where(eq(impactAssessments.id, assessmentId))
        .limit(1);
      return Boolean(row);
    } catch (err) {
      wrapDbError(err, 'Failed to verify assessment existence');
    }
  }
}

export const reportsRepository = new ReportsRepository();
