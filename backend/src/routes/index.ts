import type { FastifyInstance } from 'fastify';
import { healthRoutes } from '../modules/health/health.routes.js';
import {
  citiesRoutes,
  intersectionsRoutes,
  roadsRoutes,
} from '../modules/network/network.routes.js';
import {
  interventionsRoutes,
  projectsRoutes,
  scenariosRoutes,
} from '../modules/planning/planning.routes.js';
import { simulationsRoutes } from '../modules/simulation/simulations.routes.js';
import {
  assessmentsRoutes,
  projectReportingRoutes,
  reportsRoutes,
} from '../modules/reporting/reporting.routes.js';

export async function registerApiV1Routes(app: FastifyInstance): Promise<void> {
  await app.register(healthRoutes, { prefix: '/health' });
  await app.register(citiesRoutes, { prefix: '/cities' });
  await app.register(roadsRoutes, { prefix: '/roads' });
  await app.register(intersectionsRoutes, { prefix: '/intersections' });
  await app.register(projectsRoutes, { prefix: '/projects' });
  await app.register(projectReportingRoutes, { prefix: '/projects' });
  await app.register(scenariosRoutes, { prefix: '/scenarios' });
  await app.register(interventionsRoutes, { prefix: '/interventions' });
  await app.register(simulationsRoutes, { prefix: '/simulations' });
  await app.register(assessmentsRoutes, { prefix: '/assessments' });
  await app.register(reportsRoutes, { prefix: '/reports' });
}
