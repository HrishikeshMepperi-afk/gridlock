import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PlanningReport } from '../../../types/project.js';
import { NotFoundError } from '../../../utils/errors.js';
import { assessmentRepository } from '../assessment/assessment.repository.js';
import {
  exportAssessmentToJson,
  REPORT_JSON_SCHEMA_VERSION,
} from '../exporters/json.exporter.js';
import { exportAssessmentToPdf } from '../exporters/pdf.exporter.js';
import type {
  GenerateReportInput,
  PaginatedReportingResult,
  ReportExportContext,
  StoredReportRecord,
} from '../types/reporting.types.js';
import { reportsRepository } from './reports.repository.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPORT_STORAGE_DIR = resolve(__dirname, '../../../../storage/reports');

function toPublicReport(record: StoredReportRecord): PlanningReport {
  return {
    id: record.id,
    projectId: record.projectId,
    assessmentId: record.assessmentId,
    generatedById: record.generatedById,
    title: record.title,
    format: record.format,
    status: record.status,
    reportVersion: record.reportVersion,
    schemaVersion: record.schemaVersion,
    mimeType: record.mimeType,
    fileName: record.fileName,
    byteSize: record.byteSize,
    summary: record.summary,
    storageUrl: record.storageUrl,
    capexAssumptionVersion: record.capexAssumptionVersion,
    generatedAt: record.generatedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export async function generateReportForAssessment(
  input: GenerateReportInput
): Promise<PlanningReport> {
  const baseCtx = await reportsRepository.loadExportContextForAssessment(
    input.assessmentId
  );

  const reportId = randomUUID();
  const generatedAt = new Date();
  const generatedAtIso = generatedAt.toISOString();
  const reportTitle =
    input.title?.trim() ||
    `${baseCtx.project.name} — Traffic Impact Assessment (${baseCtx.proposedScenario.name})`;

  const exportContext: ReportExportContext = {
    ...baseCtx,
    reportId,
    reportTitle,
    generatedAtIso,
  };

  let buffer: Buffer;
  let fileName: string;
  let mimeType: string;
  let payload: Record<string, unknown> | null = null;

  if (input.format === 'pdf') {
    const exported = exportAssessmentToPdf(exportContext);
    buffer = exported.buffer;
    fileName = exported.fileName;
    mimeType = exported.mimeType;
    payload = {
      schemaVersion: REPORT_JSON_SCHEMA_VERSION,
      reportId,
      assessmentId: baseCtx.assessment.id,
      format: 'pdf',
      generatedAt: generatedAtIso,
      headline: baseCtx.assessment.networkImpact.headline,
      estimatedCapexInrCrore: baseCtx.assessment.estimatedCapexInrCrore,
    };
  } else {
    const exported = exportAssessmentToJson(exportContext);
    buffer = exported.buffer;
    fileName = exported.fileName;
    mimeType = exported.mimeType;
    payload = exported.document as unknown as Record<string, unknown>;
  }

  await mkdir(REPORT_STORAGE_DIR, { recursive: true });
  const storagePath = resolve(REPORT_STORAGE_DIR, fileName);
  await writeFile(storagePath, buffer);

  const stored = await reportsRepository.createReport({
    id: reportId,
    projectId: baseCtx.project.id,
    assessmentId: baseCtx.assessment.id,
    generatedById: input.generatedById ?? null,
    title: reportTitle,
    format: input.format,
    schemaVersion: REPORT_JSON_SCHEMA_VERSION,
    mimeType,
    fileName,
    byteSize: buffer.byteLength,
    summary: baseCtx.assessment.networkImpact.narrative,
    payload,
    storagePath,
    storageUrl: `/api/v1/reports/${reportId}/download`,
    capexAssumptionVersion: baseCtx.assessment.capexEstimate.assumptionVersion,
    generatedAt,
  });

  return toPublicReport(stored);
}

export async function getReportById(reportId: string): Promise<PlanningReport> {
  const report = await reportsRepository.findById(reportId);
  if (!report) {
    throw new NotFoundError('Planning report', reportId);
  }
  return toPublicReport(report);
}

export async function downloadReportById(reportId: string): Promise<{
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}> {
  const report = await reportsRepository.findById(reportId);
  if (!report) {
    throw new NotFoundError('Planning report', reportId);
  }

  const fallbackName =
    report.fileName ||
    `gridlock-report-${report.id.slice(0, 8)}.${report.format === 'pdf' ? 'pdf' : 'json'}`;

  if (report.storagePath) {
    try {
      const diskBuffer = await readFile(report.storagePath);
      return {
        buffer: diskBuffer,
        fileName: fallbackName,
        mimeType: report.mimeType,
      };
    } catch {
      // File may have been pruned on ephemeral filesystem; regenerate deterministically below
    }
  }

  if (report.format === 'json' && report.payload) {
    const buffer = Buffer.from(JSON.stringify(report.payload, null, 2), 'utf-8');
    return {
      buffer,
      fileName: fallbackName,
      mimeType: 'application/json; charset=utf-8',
    };
  }

  if (report.assessmentId) {
    const baseCtx = await reportsRepository.loadExportContextForAssessment(
      report.assessmentId
    );
    const exportCtx: ReportExportContext = {
      ...baseCtx,
      reportId: report.id,
      reportTitle: report.title,
      generatedAtIso: report.generatedAt,
    };

    if (report.format === 'pdf') {
      const exported = exportAssessmentToPdf(exportCtx);
      return {
        buffer: exported.buffer,
        fileName: fallbackName,
        mimeType: 'application/pdf',
      };
    }
    const exported = exportAssessmentToJson(exportCtx);
    return {
      buffer: exported.buffer,
      fileName: fallbackName,
      mimeType: 'application/json; charset=utf-8',
    };
  }

  throw new NotFoundError('Report artifact file for report', reportId);
}

export async function listProjectReports(
  projectId: string,
  options: { limit: number; offset: number; format?: 'pdf' | 'json'; assessmentId?: string }
): Promise<PaginatedReportingResult<PlanningReport>> {
  const exists = await assessmentRepository.projectExists(projectId);
  if (!exists) {
    throw new NotFoundError('Planning project', projectId);
  }
  const result = await reportsRepository.list({
    projectId,
    limit: options.limit,
    offset: options.offset,
    format: options.format,
    assessmentId: options.assessmentId,
  });
  return {
    items: result.items.map(toPublicReport),
    total: result.total,
  };
}

export async function listReports(options: {
  limit: number;
  offset: number;
  projectId?: string;
  assessmentId?: string;
  format?: 'pdf' | 'json';
}): Promise<PaginatedReportingResult<PlanningReport>> {
  const result = await reportsRepository.list(options);
  return {
    items: result.items.map(toPublicReport),
    total: result.total,
  };
}
