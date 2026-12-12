import { z } from 'zod';
import { paginationQuerySchema, uuidParamSchema } from '../../schemas/common.js';

export interface BoundingBox {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

const BBOX_FORMAT_REGEX =
  /^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/;

/**
 * Parses and validates an EPSG:4326 bounding box string (`minLng,minLat,maxLng,maxLat`).
 */
export const bboxQueryValueSchema = z
  .string()
  .trim()
  .regex(BBOX_FORMAT_REGEX, 'bbox must be minLng,minLat,maxLng,maxLat')
  .transform((raw, ctx): BoundingBox => {
    const parts = raw.split(',').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'bbox coordinates must be finite numbers',
      });
      return z.NEVER;
    }

    const [minLng, minLat, maxLng, maxLat] = parts;

    if (minLng < -180 || minLng > 180 || maxLng < -180 || maxLng > 180) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'bbox longitude values must be between -180 and 180',
      });
      return z.NEVER;
    }

    if (minLat < -90 || minLat > 90 || maxLat < -90 || maxLat > 90) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'bbox latitude values must be between -90 and 90',
      });
      return z.NEVER;
    }

    if (minLng >= maxLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'bbox minLng must be strictly less than maxLng',
      });
      return z.NEVER;
    }

    if (minLat >= maxLat) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'bbox minLat must be strictly less than maxLat',
      });
      return z.NEVER;
    }

    return { minLng, minLat, maxLng, maxLat };
  });

const optionalBooleanQuerySchema = z
  .enum(['true', 'false'])
  .transform((val) => val === 'true')
  .optional();

export const networkUuidParamSchema = uuidParamSchema;

export const listCitiesQuerySchema = paginationQuerySchema.extend({
  availability: z.enum(['available', 'sample']).optional(),
  bbox: bboxQueryValueSchema.optional(),
});

export const cityDetailQuerySchema = z.object({
  bbox: bboxQueryValueSchema.optional(),
});

export const roadTypeSchema = z.enum([
  'arterial',
  'ring_road',
  'boulevard',
  'flyover',
  'collector',
  'transit_corridor',
  'local',
]);

export const junctionTypeSchema = z.enum([
  'signalized',
  'roundabout',
  'grade_separated',
  'unsignalized',
]);

export const listRoadsQuerySchema = paginationQuerySchema.extend({
  cityId: z.string().uuid('cityId must be a valid UUID').optional(),
  locality: z.string().trim().min(1).max(160).optional(),
  roadType: roadTypeSchema.optional(),
  hasBusRoute: optionalBooleanQuerySchema,
  hasMetroAlignment: optionalBooleanQuerySchema,
  bbox: bboxQueryValueSchema.optional(),
});

export const listIntersectionsQuerySchema = paginationQuerySchema.extend({
  cityId: z.string().uuid('cityId must be a valid UUID').optional(),
  locality: z.string().trim().min(1).max(160).optional(),
  junctionType: junctionTypeSchema.optional(),
  hasTrafficSignal: optionalBooleanQuerySchema,
  bbox: bboxQueryValueSchema.optional(),
});

export type ListCitiesQuery = z.infer<typeof listCitiesQuerySchema>;
export type CityDetailQuery = z.infer<typeof cityDetailQuerySchema>;
export type ListRoadsQuery = z.infer<typeof listRoadsQuerySchema>;
export type ListIntersectionsQuery = z.infer<typeof listIntersectionsQuerySchema>;
