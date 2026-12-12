import type {
  JsonReportDocument,
  ReportExportContext,
} from '../types/reporting.types.js';

export const REPORT_JSON_SCHEMA_VERSION = '1.0.0';

export const MODELLED_ESTIMATE_DISCLAIMER =
  'MODELLED ESTIMATE NOTICE: Traffic metrics in this report are outputs of the Gridlock static IRC:106 PCU equilibrium simulation model and do not represent field-observed traffic measurements. CAPEX figures are provisional INR planning estimates pending municipal Schedule of Rates (SoR) verification.';

export function exportAssessmentToJson(context: ReportExportContext): {
  document: JsonReportDocument;
  buffer: Buffer;
  fileName: string;
  mimeType: string;
} {
  const document: JsonReportDocument = {
    schemaVersion: REPORT_JSON_SCHEMA_VERSION,
    reportId: context.reportId,
    generatedAt: context.generatedAtIso,
    disclaimer: MODELLED_ESTIMATE_DISCLAIMER,
    project: context.project,
    scenarios: {
      baseline: context.baselineScenario,
      proposed: context.proposedScenario,
    },
    interventions: context.interventions,
    assessment: context.assessment,
  };

  const serialized = JSON.stringify(document, null, 2);
  const buffer = Buffer.from(serialized, 'utf-8');
  const safeCode = context.project.code.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
  const fileName = `gridlock-impact-${safeCode}-${context.reportId.slice(0, 8)}.json`;

  return {
    document,
    buffer,
    fileName,
    mimeType: 'application/json; charset=utf-8',
  };
}
