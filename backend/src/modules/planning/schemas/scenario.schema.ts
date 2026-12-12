import { z } from 'zod';
import { paginationQuerySchema } from '../../../schemas/common.js';

export const scenarioStatusSchema = z.enum([
  'draft',
  'ready',
  'simulated',
  'archived',
]);

export const scenarioIdParamSchema = z.object({
  scenarioId: z.string().uuid('scenarioId must be a valid UUID'),
});

export const createScenarioSchema = z.object({
  name: z.string().trim().min(2, 'name must be at least 2 characters').max(200),
  description: z.string().trim().max(2000).default(''),
  status: z.enum(['draft', 'ready']).default('draft'),
  isActive: z.boolean().default(false),
  createdById: z.string().uuid().nullable().optional(),
  // Explicitly disallow callers from requesting isBaseline: true via public scenario creation
  isBaseline: z
    .literal(false, {
      errorMap: () => ({
        message: 'Baseline scenarios are automatically created with a project and cannot be manually added',
      }),
    })
    .optional(),
});

export const updateScenarioSchema = z
  .object({
    name: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(2000).optional(),
    status: scenarioStatusSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update a scenario',
  });

export const listScenariosQuerySchema = paginationQuerySchema.extend({
  status: scenarioStatusSchema.optional(),
  isBaseline: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const simulationPackageQuerySchema = z.object({
  timeOfDayMinutes: z.coerce.number().int().min(0).max(1439).default(570),
});

export type CreateScenarioInput = z.output<typeof createScenarioSchema>;
export type UpdateScenarioInput = z.output<typeof updateScenarioSchema>;
export type ListScenariosQuery = z.output<typeof listScenariosQuerySchema>;
