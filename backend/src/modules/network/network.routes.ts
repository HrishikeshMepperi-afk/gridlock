import type { FastifyInstance } from 'fastify';
import {
  handleGetCityById,
  handleGetIntersectionById,
  handleGetRoadById,
  handleListCities,
  handleListIntersections,
  handleListRoads,
} from './network.controller.js';

/**
 * Workstream 2: Road Network & Mapping Data
 * Mounted at /api/v1/cities
 */
export async function citiesRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', handleListCities);
  app.get('/:id', handleGetCityById);
}

/**
 * Workstream 2: Road Network & Mapping Data
 * Mounted at /api/v1/roads
 */
export async function roadsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', handleListRoads);
  app.get('/:id', handleGetRoadById);
}

/**
 * Workstream 2: Road Network & Mapping Data
 * Mounted at /api/v1/intersections
 */
export async function intersectionsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', handleListIntersections);
  app.get('/:id', handleGetIntersectionById);
}
