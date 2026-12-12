import type { FastifyInstance } from 'fastify';
import { interventionsController } from './interventions.controller.js';

/**
 * Mounted at /api/v1/interventions
 */
export async function interventionsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/:interventionId', (req, reply) =>
    interventionsController.getById(req, reply)
  );
  app.patch('/:interventionId', (req, reply) =>
    interventionsController.update(req, reply)
  );
  app.delete('/:interventionId', (req, reply) =>
    interventionsController.remove(req, reply)
  );
}
