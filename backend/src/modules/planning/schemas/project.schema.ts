import { z } from 'zod';
import { paginationQuerySchema } from '../../../schemas/common.js';

export const projectStatusSchema = z.enum([
  'draft',
  'ready',
  'in_progress',
  'completed',
]);

export const reviewStageSchema = z.enum([
  'draft',
  'technical_review',
  'authority_review',
  'approved',
  'revision_requested',
]);

export const projectIdParamSchema = z.object({
  projectId: z.string().uuid('projectId must be a valid UUID'),
});

export const createProjectSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'code must be at least 3 characters')
    .max(48)
    .optional(),
  name: z.string().trim().min(3, 'name must be at least 3 characters').max(240),
  description: z.string().trim().max(3000).default(''),
  interventionSummary: z.string().trim().max(280).default(''),
  cityId: z.string().uuid('cityId must be a valid UUID'),
  ownerId: z.string().uuid('ownerId must be a valid UUID').nullable().optional(),
  locality: z.string().trim().min(2).max(180).optional(),
  studyArea: z.string().trim().min(2).max(240).optional(),
  authority: z.string().trim().min(2).max(220).default('Municipal Traffic Authority'),
  status: projectStatusSchema.default('draft'),
  reviewStage: reviewStageSchema.default('draft'),
  tags: z.array(z.string().trim().min(1).max(48)).max(15).default([]),
});

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(3).max(240).optional(),
    description: z.string().trim().max(3000).optional(),
    interventionSummary: z.string().trim().max(280).optional(),
    locality: z.string().trim().min(2).max(180).optional(),
    studyArea: z.string().trim().min(2).max(240).optional(),
    authority: z.string().trim().min(2).max(220).optional(),
    status: projectStatusSchema.optional(),
    reviewStage: reviewStageSchema.optional(),
    tags: z.array(z.string().trim().min(1).max(48)).max(15).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update a project',
  });

export const listProjectsQuerySchema = paginationQuerySchema.extend({
  cityId: z.string().uuid().optional(),
  status: projectStatusSchema.optional(),
  reviewStage: reviewStageSchema.optional(),
  search: z.string().trim().min(1).max(120).optional(),
});

export type CreateProjectInput = z.output<typeof createProjectSchema>;
export type UpdateProjectInput = z.output<typeof updateProjectSchema>;
export type ListProjectsQuery = z.output<typeof listProjectsQuerySchema>;
