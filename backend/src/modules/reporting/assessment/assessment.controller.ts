import type { FastifyReply, FastifyRequest } from 'fastify';
import { parseOrThrow } from '../../../schemas/common.js';
import { sendSuccess } from '../../../utils/response.js';
import {
  assessmentIdParamSchema,
  generateAssessmentBodySchema,
  listAssessmentsQuerySchema,
  projectIdParamSchema,
} from '../schemas/assessment.schema.js';
import type { CapexUnitCostSchedule } from '../types/reporting.types.js';
import {
  generateImpactAssessment,
  getImpactAssessmentById,
  listProjectImpactAssessments,
} from './assessment.service.js';

export class AssessmentController {
  async generateForProject(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> {
    const { projectId } = parseOrThrow(projectIdParamSchema, request.params);
    const body = parseOrThrow(generateAssessmentBodySchema, request.body);

    const assessment = await generateImpactAssessment({
      projectId,
      baselineScenarioId: body.baselineScenarioId,
      proposedScenarioId: body.proposedScenarioId,
      baselineSimulationId: body.baselineSimulationId,
      proposedSimulationId: body.proposedSimulationId,
      capexAssumptionVersion: body.capexAssumptionVersion,
      customUnitCosts: body.customUnitCosts as Partial<CapexUnitCostSchedule> | undefined,
    });

    return sendSuccess(reply, assessment, 201);
  }

  async getById(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { assessmentId } = parseOrThrow(assessmentIdParamSchema, request.params);
    const assessment = await getImpactAssessmentById(assessmentId);
    return sendSuccess(reply, assessment, 200);
  }

  async listForProject(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> {
    const { projectId } = parseOrThrow(projectIdParamSchema, request.params);
    const query = parseOrThrow(listAssessmentsQuerySchema, request.query);

    const result = await listProjectImpactAssessments(projectId, {
      limit: query.limit,
      offset: query.offset,
      proposedScenarioId: query.proposedScenarioId,
    });

    return sendSuccess(reply, result.items, 200, {
      total: result.total,
      limit: query.limit,
      offset: query.offset,
    });
  }
}

export const assessmentController = new AssessmentController();
