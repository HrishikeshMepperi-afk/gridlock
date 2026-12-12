import type { FastifyInstance } from 'fastify';
import { assessmentController } from './assessment/assessment.controller.js';
import { reportsController } from './reports/reports.controller.js';
export { reportsRoutes } from './reports/reports.routes.js';

/**
 * Mounted at /api/v1/assessments
 */
export async function assessmentsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/:assessmentId', (req, reply) => assessmentController.getById(req, reply));
  app.post('/:assessmentId/reports', (req, reply) =>
    reportsController.generateForAssessment(req, reply)
  );
}

/**
 * Project-scoped assessment and report history routes.
 * Mounted at /api/v1/projects alongside Dev 3's projectsRoutes.
 */
export async function projectReportingRoutes(app: FastifyInstance): Promise<void> {
  app.post('/:projectId/assessments', (req, reply) =>
    assessmentController.generateForProject(req, reply)
  );
  app.get('/:projectId/assessments', (req, reply) =>
    assessmentController.listForProject(req, reply)
  );
  app.get('/:projectId/reports', (req, reply) =>
    reportsController.listForProject(req, reply)
  );
}
