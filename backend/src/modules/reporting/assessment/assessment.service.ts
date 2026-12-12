import type {
  ImpactAssessment,
  SimulationAssumptionsMetadata,
} from '../../../types/simulation.js';
import { NotFoundError } from '../../../utils/errors.js';
import type {
  AssessmentComputationContext,
  CapexUnitCostSchedule,
  GenerateImpactAssessmentInput,
  PaginatedReportingResult,
} from '../types/reporting.types.js';
import { validateSimulationCompatibility } from '../validators/reporting.validator.js';
import { assessmentRepository } from './assessment.repository.js';
import { calculateCapexEstimate } from './capex.service.js';
import { computeJunctionImpacts } from './junction-impact.service.js';
import { computeNetworkImpact } from './network-impact.service.js';
import { computeRoadImpacts } from './road-impact.service.js';
import { buildAssessmentSummary } from './summary.service.js';

/**
 * Pure computation pipeline: given a validated AssessmentComputationContext and
 * CAPEX unit-cost schedule, deterministically calculates all impacts without DB I/O.
 */
export function computeImpactAssessmentFromContext(
  ctx: AssessmentComputationContext,
  capexSchedule?: CapexUnitCostSchedule
) {
  validateSimulationCompatibility(ctx);

  const roadsById = new Map(ctx.roads.map((r) => [r.id, r]));
  const intersectionsById = new Map(ctx.intersections.map((i) => [i.id, i]));

  const roadImpacts = computeRoadImpacts({
    baselineFlows: ctx.baselineResult.roadFlows,
    proposedFlows: ctx.proposedResult.roadFlows,
    roadsById,
    interventions: ctx.interventions,
  });

  const junctionImpacts = computeJunctionImpacts({
    intersections: ctx.intersections,
    baselineFlows: ctx.baselineResult.roadFlows,
    proposedFlows: ctx.proposedResult.roadFlows,
    interventions: ctx.interventions,
  });

  const networkImpact = computeNetworkImpact({
    baselineMetrics: ctx.baselineResult.aggregateMetrics,
    proposedMetrics: ctx.proposedResult.aggregateMetrics,
    baselineFlows: ctx.baselineResult.roadFlows,
    proposedFlows: ctx.proposedResult.roadFlows,
    roadsById,
    roadImpacts,
    junctionImpacts,
  });

  const capexEstimate = calculateCapexEstimate({
    interventions: ctx.interventions,
    roadsById,
    intersectionsById,
    schedule: capexSchedule,
  });

  const summaryBundle = buildAssessmentSummary({
    networkImpact,
    roadImpacts,
    junctionImpacts,
    capexEstimate,
    baselineEngineVersion: ctx.baselineSimulation.engineVersion,
    proposedEngineVersion: ctx.proposedSimulation.engineVersion,
  });

  const simulationAssumptions: SimulationAssumptionsMetadata = {
    baselineEngineVersion: ctx.baselineSimulation.engineVersion,
    proposedEngineVersion: ctx.proposedSimulation.engineVersion,
    baselineTimeOfDayMinutes: ctx.baselineSimulation.timeOfDayMinutes,
    proposedTimeOfDayMinutes: ctx.proposedSimulation.timeOfDayMinutes,
    baselineScenarioVersion: ctx.baselineScenario.version,
    proposedScenarioVersion: ctx.proposedScenario.version,
    cityId: ctx.project.cityId,
    studyArea: ctx.project.studyArea,
    modelType: 'Static IRC:106-1990 PCU Frank-Wolfe User Equilibrium (BPR)',
    disclaimer:
      'Modelled simulation output for urban planning comparison; not field-observed traffic data.',
  };

  return {
    simulationAssumptions,
    baselineMetrics: ctx.baselineResult.aggregateMetrics,
    modifiedMetrics: ctx.proposedResult.aggregateMetrics,
    networkImpact,
    roadImpacts,
    junctionImpacts,
    capexEstimate,
    ...summaryBundle,
  };
}

/**
 * Generates and persists a versioned ImpactAssessment by comparing stored baseline
 * and proposed SimulationResult records for a planning project.
 */
export async function generateImpactAssessment(
  input: GenerateImpactAssessmentInput
): Promise<ImpactAssessment> {
  const ctx = await assessmentRepository.loadComputationContext(input);
  const capexSchedule = await assessmentRepository.resolveCapexSchedule(
    input.capexAssumptionVersion,
    input.customUnitCosts
  );

  const computed = computeImpactAssessmentFromContext(ctx, capexSchedule);

  return assessmentRepository.persistAssessment({
    projectId: ctx.project.id,
    baselineScenarioId: ctx.baselineScenario.id,
    proposedScenarioId: ctx.proposedScenario.id,
    baselineSimulationId: ctx.baselineSimulation.id,
    proposedSimulationId: ctx.proposedSimulation.id,
    baselineResultId: ctx.baselineResult.id,
    proposedResultId: ctx.proposedResult.id,
    simulationAssumptions: computed.simulationAssumptions,
    baselineMetrics: computed.baselineMetrics,
    modifiedMetrics: computed.modifiedMetrics,
    networkImpact: computed.networkImpact,
    roadImpacts: computed.roadImpacts,
    junctionImpacts: computed.junctionImpacts,
    capexEstimate: computed.capexEstimate,
    summaryReport: computed.summary,
    positiveFindings: computed.positiveFindings,
    spilloverRisks: computed.spilloverRisks,
    recommendedMitigations: computed.recommendedMitigations,
    dataLimitations: computed.dataLimitations,
  });
}

export async function getImpactAssessmentById(
  assessmentId: string
): Promise<ImpactAssessment> {
  const assessment = await assessmentRepository.findById(assessmentId);
  if (!assessment) {
    throw new NotFoundError('Impact assessment', assessmentId);
  }
  return assessment;
}

export async function listProjectImpactAssessments(
  projectId: string,
  options: { limit: number; offset: number; proposedScenarioId?: string }
): Promise<PaginatedReportingResult<ImpactAssessment>> {
  const exists = await assessmentRepository.projectExists(projectId);
  if (!exists) {
    throw new NotFoundError('Planning project', projectId);
  }
  return assessmentRepository.listByProject(projectId, options);
}
