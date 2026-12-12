import { parseOrThrow } from '../../../schemas/common.js';
import { ValidationError } from '../../../utils/errors.js';
import type { SupportedPlanningInterventionType } from '../types/planning.types.js';
import {
  busLaneConfigSchema,
  createInterventionSchema,
  interventionIdParamSchema,
  listInterventionsQuerySchema,
  oneWayConfigSchema,
  roadClosureConfigSchema,
  signalTimingConfigSchema,
  updateInterventionSchema,
  type CreateInterventionInput,
  type ListInterventionsQuery,
  type UpdateInterventionInput,
} from '../schemas/intervention.schema.js';

export function validateInterventionIdParam(params: unknown): {
  interventionId: string;
} {
  return parseOrThrow(interventionIdParamSchema, params);
}

export function validateCreateIntervention(body: unknown): CreateInterventionInput {
  return parseOrThrow(createInterventionSchema, body);
}

export function validateUpdateIntervention(body: unknown): UpdateInterventionInput {
  return parseOrThrow(updateInterventionSchema, body);
}

export function validateListInterventionsQuery(
  query: unknown
): ListInterventionsQuery {
  return parseOrThrow(listInterventionsQuerySchema, query);
}

/**
 * Validates an updated `config` payload against the intervention's immutable `type`.
 */
export function validateInterventionConfigForType(
  type: SupportedPlanningInterventionType,
  config: unknown
) {
  switch (type) {
    case 'bus_lane':
      return parseOrThrow(busLaneConfigSchema, config);
    case 'road_closure':
      return parseOrThrow(roadClosureConfigSchema, config);
    case 'one_way_conversion':
      return parseOrThrow(oneWayConfigSchema, config);
    case 'signal_timing':
      return parseOrThrow(signalTimingConfigSchema, config);
    default:
      throw new ValidationError(`Unsupported intervention type: ${String(type)}`);
  }
}
