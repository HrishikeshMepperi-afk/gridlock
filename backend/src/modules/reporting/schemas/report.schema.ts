import { z } from 'zod';
import { paginationQuerySchema } from '../../../schemas/common.js';

export const reportIdParamSchema = z.object({
  reportId: z.string().uuid('reportId must be a valid UUID'),
});

export const generateReportBodySchema = z.object({
  format: z.enum(['pdf', 'json']).default('json'),
  title: z.string().trim().min(3).max(240).optional(),
});

export const listReportsQuerySchema = paginationQuerySchema.extend({
  format: z.enum(['pdf', 'json']).optional(),
  assessmentId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
});

export type GenerateReportBody = z.infer<typeof generateReportBodySchema>;
export type ListReportsQuery = z.infer<typeof listReportsQuerySchema>;
