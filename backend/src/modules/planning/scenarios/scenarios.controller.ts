import type { FastifyReply, FastifyRequest } from 'fastify';
import { sendSuccess } from '../../../utils/response.js';
import { validateProjectIdParam } from '../validators/project.validator.js';
import {
  validateCreateScenario,
  validateListScenariosQuery,
  validateScenarioIdParam,
  validateSimulationPackageQuery,
  validateUpdateScenario,
} from '../validators/scenario.validator.js';
import { planningSimulationProvider } from '../simulationPayload.service.js';
import { scenariosService } from './scenarios.service.js';

export class ScenariosController {
  async createForProject(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> {
    const { projectId } = validateProjectIdParam(request.params);
    const body = validateCreateScenario(request.body);
    const scenario = await scenariosService.createScenario(projectId, body);
    return sendSuccess(reply, scenario, 201);
  }

  async listForProject(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> {
    const { projectId } = validateProjectIdParam(request.params);
    const query = validateListScenariosQuery(request.query);
    const result = await scenariosService.listProjectScenarios(projectId, query);
    return sendSuccess(reply, result.items, 200, {
      total: result.total,
      limit: result.limit,
      offset: result.offset,
    });
  }

  async getBaselineForProject(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> {
    const { projectId } = validateProjectIdParam(request.params);
    const baseline = await scenariosService.getBaselineScenario(projectId);
    return sendSuccess(reply, baseline, 200);
  }

  async getInProject(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> {
    const { projectId } = validateProjectIdParam(request.params);
    const { scenarioId } = validateScenarioIdParam(request.params);
    const scenario = await scenariosService.getScenarioInProject(projectId, scenarioId);
    return sendSuccess(reply, scenario, 200);
  }

  async getById(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { scenarioId } = validateScenarioIdParam(request.params);
    const scenario = await scenariosService.getScenarioById(scenarioId);
    return sendSuccess(reply, scenario, 200);
  }

  async update(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { scenarioId } = validateScenarioIdParam(request.params);
    const body = validateUpdateScenario(request.body);
    const scenario = await scenariosService.updateScenario(scenarioId, body);
    return sendSuccess(reply, scenario, 200);
  }

  async remove(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { scenarioId } = validateScenarioIdParam(request.params);
    const result = await scenariosService.deleteScenario(scenarioId);
    return sendSuccess(reply, result, 200);
  }

  async getSimulationPackage(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> {
    const { scenarioId } = validateScenarioIdParam(request.params);
    const { timeOfDayMinutes } = validateSimulationPackageQuery(request.query);
    const pkg = await planningSimulationProvider.getSimulationPackage(
      scenarioId,
      timeOfDayMinutes
    );
    return sendSuccess(reply, pkg, 200);
  }
}

export const scenariosController = new ScenariosController();
