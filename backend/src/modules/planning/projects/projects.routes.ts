import type { FastifyInstance } from 'fastify';
import { projectsController } from './projects.controller.js';
import { scenariosController } from '../scenarios/scenarios.controller.js';

/**
 * Mounted at /api/v1/projects
 */
export async function projectsRoutes(app: FastifyInstance): Promise<void> {
  app.post('/', (req, reply) => projectsController.create(req, reply));
  app.get('/', (req, reply) => projectsController.list(req, reply));
  app.get('/:projectId', (req, reply) => projectsController.getById(req, reply));
  app.patch('/:projectId', (req, reply) => projectsController.update(req, reply));
  app.delete('/:projectId', (req, reply) => projectsController.remove(req, reply));

  // Project-scoped scenario routes
  app.post('/:projectId/scenarios', (req, reply) =>
    scenariosController.createForProject(req, reply)
  );
  app.get('/:projectId/scenarios', (req, reply) =>
    scenariosController.listForProject(req, reply)
  );
  app.get('/:projectId/scenarios/:scenarioId', (req, reply) =>
    scenariosController.getInProject(req, reply)
  );
  app.get('/:projectId/baseline', (req, reply) =>
    scenariosController.getBaselineForProject(req, reply)
  );
}
