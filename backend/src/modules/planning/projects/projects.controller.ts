import type { FastifyReply, FastifyRequest } from 'fastify';
import { sendSuccess } from '../../../utils/response.js';
import {
  validateCreateProject,
  validateListProjectsQuery,
  validateProjectIdParam,
  validateUpdateProject,
} from '../validators/project.validator.js';
import { projectsService } from './projects.service.js';

export class ProjectsController {
  async create(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const body = validateCreateProject(request.body);
    const project = await projectsService.createProject(body);
    return sendSuccess(reply, project, 201);
  }

  async list(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const query = validateListProjectsQuery(request.query);
    const result = await projectsService.listProjects(query);
    return sendSuccess(reply, result.items, 200, {
      total: result.total,
      limit: result.limit,
      offset: result.offset,
    });
  }

  async getById(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { projectId } = validateProjectIdParam(request.params);
    const project = await projectsService.getProjectById(projectId);
    return sendSuccess(reply, project, 200);
  }

  async update(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { projectId } = validateProjectIdParam(request.params);
    const body = validateUpdateProject(request.body);
    const project = await projectsService.updateProject(projectId, body);
    return sendSuccess(reply, project, 200);
  }

  async remove(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { projectId } = validateProjectIdParam(request.params);
    const result = await projectsService.deleteProject(projectId);
    return sendSuccess(reply, result, 200);
  }
}

export const projectsController = new ProjectsController();
