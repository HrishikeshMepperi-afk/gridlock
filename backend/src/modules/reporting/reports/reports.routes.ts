import type { FastifyInstance } from 'fastify';
import { assessmentController } from '../assessment/assessment.controller.js';
import { reportsController } from './reports.controller.js';

/**
 * Mounted at /api/v1/reports
 */
export async function reportsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', (req, reply) => reportsController.listAll(req, reply));
  app.get('/assessments/:assessmentId', (req, reply) =>
    assessmentController.getById(req, reply)
  );
  app.get('/:reportId', (req, reply) => reportsController.getById(req, reply));
  app.get('/:reportId/download', (req, reply) =>
    reportsController.download(req, reply)
  );
}
