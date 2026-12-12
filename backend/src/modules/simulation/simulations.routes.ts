import type { FastifyInstance } from 'fastify';
import {
  paginationQuerySchema,
  parseOrThrow,
  uuidParamSchema,
} from '../../schemas/common.js';
import { NotImplementedError } from '../../utils/errors.js';
import { handleTriggerSimulation } from './simulation.controller.js';

/**
 * Workstream 4: Traffic Simulation Engine
 * Mounted at /api/v1/simulations
 */
export async function simulationsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', async (request) => {
    parseOrThrow(paginationQuerySchema, request.query);
    throw new NotImplementedError(
      'GET /api/v1/simulations',
      'Developer 4 (Traffic Simulation Engine)'
    );
  });

  app.post('/', handleTriggerSimulation);

  app.get('/:id', async (request) => {
    parseOrThrow(uuidParamSchema, request.params);
    throw new NotImplementedError(
      'GET /api/v1/simulations/:id',
      'Developer 4 (Traffic Simulation Engine)'
    );
  });

  app.get('/:id/results', async (request) => {
    parseOrThrow(uuidParamSchema, request.params);
    throw new NotImplementedError(
      'GET /api/v1/simulations/:id/results',
      'Developer 4 (Traffic Simulation Engine)'
    );
  });
}
