import { z } from 'zod';
import { paginationQuerySchema } from '../../../schemas/common.js';

export const directionSchema = z.enum([
  'inbound',
  'outbound',
  'bidirectional',
  'northbound',
  'southbound',
  'eastbound',
  'westbound',
]);

export const oneWayDirectionSchema = z.enum([
  'inbound',
  'outbound',
  'northbound',
  'southbound',
  'eastbound',
  'westbound',
]);

export const supportedInterventionTypeSchema = z.enum([
  'bus_lane',
  'road_closure',
  'one_way_conversion',
  'signal_timing',
]);

export const busLaneConfigSchema = z.object({
  roadId: z.string().uuid('config.roadId must be a valid UUID'),
  direction: directionSchema,
  lanesAffected: z.number().int().min(1).max(4),
  laneAllocation: z.enum(['curbside', 'median', 'dedicated_24h', 'peak_only']),
  enabled: z.boolean().default(true),
});

export const roadClosureConfigSchema = z.object({
  roadId: z.string().uuid('config.roadId must be a valid UUID'),
  direction: directionSchema.optional(),
  closureStatus: z.enum([
    'full_closure',
    'partial_closure',
    'pedestrian_only',
    'peak_hours',
  ]),
  reason: z.string().trim().max(300).optional(),
});

export const oneWayConfigSchema = z.object({
  roadId: z.string().uuid('config.roadId must be a valid UUID'),
  newDirection: oneWayDirectionSchema,
  previousDirection: directionSchema.optional(),
});

export const signalPhaseSchema = z.object({
  phaseName: z.string().trim().min(1).max(80),
  approachIds: z.array(z.string().min(1)).min(1),
  greenDurationSec: z.number().int().min(5).max(180),
  yellowDurationSec: z.number().int().min(2).max(10),
  redDurationSec: z.number().int().min(5).max(180),
});

export const signalTimingConfigSchema = z.object({
  intersectionId: z.string().uuid('config.intersectionId must be a valid UUID'),
  phases: z.array(signalPhaseSchema).min(1, 'At least one signal phase is required').max(8),
  greenDurationSec: z.number().int().min(5).max(180),
  yellowDurationSec: z.number().int().min(2).max(10),
  redDurationSec: z.number().int().min(5).max(180),
  transitSignalPriority: z.boolean().optional(),
});

const baseInterventionFields = {
  targetName: z.string().trim().min(2).max(240).optional(),
  label: z.string().trim().min(2).max(180),
  summary: z.string().trim().max(500).default(''),
  enabled: z.boolean().default(true),
  estimatedCostInrLakhs: z.number().min(0).max(500000).default(0),
  projectId: z.string().uuid().optional(),
  createdById: z.string().uuid().nullable().optional(),
};

export const createInterventionSchema = z.discriminatedUnion('type', [
  z.object({
    ...baseInterventionFields,
    type: z.literal('bus_lane'),
    config: busLaneConfigSchema,
  }),
  z.object({
    ...baseInterventionFields,
    type: z.literal('road_closure'),
    config: roadClosureConfigSchema,
  }),
  z.object({
    ...baseInterventionFields,
    type: z.literal('one_way_conversion'),
    config: oneWayConfigSchema,
  }),
  z.object({
    ...baseInterventionFields,
    type: z.literal('signal_timing'),
    config: signalTimingConfigSchema,
  }),
]);

export const updateInterventionSchema = z
  .object({
    label: z.string().trim().min(2).max(180).optional(),
    summary: z.string().trim().max(500).optional(),
    enabled: z.boolean().optional(),
    estimatedCostInrLakhs: z.number().min(0).max(500000).optional(),
    targetName: z.string().trim().min(2).max(240).optional(),
    config: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update an intervention',
  });

export const interventionIdParamSchema = z.object({
  interventionId: z.string().uuid('interventionId must be a valid UUID'),
});

export const listInterventionsQuerySchema = paginationQuerySchema.extend({
  type: supportedInterventionTypeSchema.optional(),
  enabled: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export type CreateInterventionInput = z.output<typeof createInterventionSchema>;
export type UpdateInterventionInput = z.output<typeof updateInterventionSchema>;
export type ListInterventionsQuery = z.output<typeof listInterventionsQuerySchema>;
