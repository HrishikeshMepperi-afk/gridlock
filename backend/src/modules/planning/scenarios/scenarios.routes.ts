import type { FastifyInstance } from 'fastify';
import { scenariosController } from './scenarios.controller.js';
import { interventionsController } from '../interventions/interventions.controller.js';

/**
 * Mounted at /api/v1/scenarios
 */
export async function scenariosRoutes(app: FastifyInstance): Promise<void> {
  app.get('/:scenarioId', (req, reply) => scenariosController.getById(req, reply));
  app.patch('/:scenarioId', (req, reply) => scenariosController.update(req, reply));
  app.delete('/:scenarioId', (req, reply) => scenariosController.remove(req, reply));

  // Read-only structured package for Workstream 4 (Simulation Engine)
  app.get('/:scenarioId/simulation-input', (req, reply) =>
    scenariosController.getSimulationPackage(req, reply)
  );

  // Scenario-scoped intervention routes
  app.post('/:scenarioId/interventions', (req, reply) =>
    interventionsController.createForScenario(req, reply)
  );
  app.get('/:scenarioId/interventions', (req, reply) =>
    interventionsController.listForScenario(req, reply)
  );
}
