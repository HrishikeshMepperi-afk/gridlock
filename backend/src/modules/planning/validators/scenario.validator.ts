import { parseOrThrow } from '../../../schemas/common.js';
import {
  createScenarioSchema,
  listScenariosQuerySchema,
  scenarioIdParamSchema,
  simulationPackageQuerySchema,
  updateScenarioSchema,
  type CreateScenarioInput,
  type ListScenariosQuery,
  type UpdateScenarioInput,
} from '../schemas/scenario.schema.js';

export function validateScenarioIdParam(params: unknown): { scenarioId: string } {
  return parseOrThrow(scenarioIdParamSchema, params);
}

export function validateCreateScenario(body: unknown): CreateScenarioInput {
  return parseOrThrow(createScenarioSchema, body);
}

export function validateUpdateScenario(body: unknown): UpdateScenarioInput {
  return parseOrThrow(updateScenarioSchema, body);
}

export function validateListScenariosQuery(query: unknown): ListScenariosQuery {
  return parseOrThrow(listScenariosQuerySchema, query);
}

export function validateSimulationPackageQuery(query: unknown): {
  timeOfDayMinutes: number;
} {
  return parseOrThrow(simulationPackageQuerySchema, query);
}
