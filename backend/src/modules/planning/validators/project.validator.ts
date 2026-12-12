import { parseOrThrow } from '../../../schemas/common.js';
import {
  createProjectSchema,
  listProjectsQuerySchema,
  projectIdParamSchema,
  updateProjectSchema,
  type CreateProjectInput,
  type ListProjectsQuery,
  type UpdateProjectInput,
} from '../schemas/project.schema.js';

export function validateProjectIdParam(params: unknown): { projectId: string } {
  return parseOrThrow(projectIdParamSchema, params);
}

export function validateCreateProject(body: unknown): CreateProjectInput {
  return parseOrThrow(createProjectSchema, body);
}

export function validateUpdateProject(body: unknown): UpdateProjectInput {
  return parseOrThrow(updateProjectSchema, body);
}

export function validateListProjectsQuery(query: unknown): ListProjectsQuery {
  return parseOrThrow(listProjectsQuerySchema, query);
}
