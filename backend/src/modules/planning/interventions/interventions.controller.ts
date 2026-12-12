import type { FastifyReply, FastifyRequest } from 'fastify';
import { sendSuccess } from '../../../utils/response.js';
import { validateScenarioIdParam } from '../validators/scenario.validator.js';
import {
  validateCreateIntervention,
  validateInterventionIdParam,
  validateListInterventionsQuery,
  validateUpdateIntervention,
} from '../validators/intervention.validator.js';
import { interventionsService } from './interventions.service.js';

export class InterventionsController {
  async createForScenario(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> {
    const { scenarioId } = validateScenarioIdParam(request.params);
    const body = validateCreateIntervention(request.body);
    const item = await interventionsService.createIntervention(scenarioId, body);
    return sendSuccess(reply, item, 201);
  }

  async listForScenario(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> {
    const { scenarioId } = validateScenarioIdParam(request.params);
    const query = validateListInterventionsQuery(request.query);
    const result = await interventionsService.listByScenario(scenarioId, query);
    return sendSuccess(reply, result.items, 200, {
      total: result.total,
      limit: result.limit,
      offset: result.offset,
    });
  }

  async getById(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { interventionId } = validateInterventionIdParam(request.params);
    const item = await interventionsService.getInterventionById(interventionId);
    return sendSuccess(reply, item, 200);
  }

  async update(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { interventionId } = validateInterventionIdParam(request.params);
    const body = validateUpdateIntervention(request.body);
    const item = await interventionsService.updateIntervention(interventionId, body);
    return sendSuccess(reply, item, 200);
  }

  async remove(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { interventionId } = validateInterventionIdParam(request.params);
    const result = await interventionsService.deleteIntervention(interventionId);
    return sendSuccess(reply, result, 200);
  }
}

export const interventionsController = new InterventionsController();
