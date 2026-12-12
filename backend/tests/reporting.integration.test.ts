import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { buildApp } from '../src/app.js';
import { checkDatabaseHealth, db } from '../src/db/client.js';
import { cities, intersections, planningProjects, roads } from '../src/db/schema/index.js';
import { seedNetworkData } from '../src/modules/network/network.seeder.js';

const dbHealth = await checkDatabaseHealth();
const describeIfDb = dbHealth.status === 'connected' ? describe : describe.skip;

describeIfDb('Reporting Module — End-to-End Integration (Network -> Planning -> Simulation -> Assessment -> Reports)', () => {
  let app: FastifyInstance;
  let hyderabadCityId = '';
  let sampleRoadId = '';
  let sampleIntersectionId = '';
  const createdProjectIds: string[] = [];

  beforeAll(async () => {
    app = await buildApp({ logger: false });
    await app.ready();

    // Ensure Hyderabad network seed data is present in PostgreSQL
    await seedNetworkData();

    const [hydCity] = await db
      .select({ id: cities.id })
      .from(cities)
      .where(eq(cities.slug, 'hyderabad-hitec'))
      .limit(1);
    if (!hydCity) {
      throw new Error('Expected hyderabad-hitec city after seeding');
    }
    hyderabadCityId = hydCity.id;

    const hydRoads = await db
      .select({ id: roads.id })
      .from(roads)
      .where(eq(roads.cityId, hyderabadCityId))
      .limit(2);
    sampleRoadId = hydRoads[0]!.id;

    const hydIntersections = await db
      .select({ id: intersections.id })
      .from(intersections)
      .where(eq(intersections.cityId, hyderabadCityId))
      .limit(1);
    sampleIntersectionId = hydIntersections[0]!.id;
  }, 30000);

  afterAll(async () => {
    for (const projectId of createdProjectIds) {
      await db.delete(planningProjects).where(eq(planningProjects.id, projectId));
    }
    await app.close();
  }, 20000);

  it(
    'runs baseline + proposed simulations, persists versioned impact assessments, and exports PDF & JSON reports',
    async () => {
      // 1. Create planning project (auto-creates baseline scenario)
      const projRes = await app.inject({
        method: 'POST',
        url: '/api/v1/projects',
        payload: {
          name: 'HITEC City Reporting E2E Corridor',
          description: 'End-to-end verification of Impact Assessment & Reporting',
          cityId: hyderabadCityId,
          locality: 'Madhapur',
          studyArea: 'HITEC City - Madhapur',
          authority: 'GHMC / HMDA',
        },
      });
      expect(projRes.statusCode).toBe(201);
      const project = projRes.json().data;
      createdProjectIds.push(project.id);
      const baselineScenarioId: string = project.baselineScenario.id;

      // 2. Create proposed scenario + interventions
      const propScenRes = await app.inject({
        method: 'POST',
        url: `/api/v1/projects/${project.id}/scenarios`,
        payload: {
          name: 'Bus Priority + Junction Retiming Option',
          description: 'Dedicated bus lane and signal TSP',
        },
      });
      expect(propScenRes.statusCode).toBe(201);
      const proposedScenarioId: string = propScenRes.json().data.id;

      const busIntRes = await app.inject({
        method: 'POST',
        url: `/api/v1/scenarios/${proposedScenarioId}/interventions`,
        payload: {
          type: 'bus_lane',
          label: 'Dedicated Bus Lane',
          config: {
            roadId: sampleRoadId,
            direction: 'inbound',
            lanesAffected: 1,
            laneAllocation: 'median',
            enabled: true,
          },
        },
      });
      expect(busIntRes.statusCode).toBe(201);

      const sigIntRes = await app.inject({
        method: 'POST',
        url: `/api/v1/scenarios/${proposedScenarioId}/interventions`,
        payload: {
          type: 'signal_timing',
          label: 'Signal Retiming with TSP',
          config: {
            intersectionId: sampleIntersectionId,
            phases: [
              { phaseName: 'NS', approachIds: ['a1'], greenDurationSec: 40, yellowDurationSec: 4, redDurationSec: 76 },
              { phaseName: 'EW', approachIds: ['a2'], greenDurationSec: 36, yellowDurationSec: 4, redDurationSec: 80 },
              { phaseName: 'PED', approachIds: ['a3'], greenDurationSec: 18, yellowDurationSec: 3, redDurationSec: 99 },
            ],
            greenDurationSec: 40,
            yellowDurationSec: 4,
            redDurationSec: 76,
            transitSignalPriority: true,
          },
        },
      });
      expect(sigIntRes.statusCode).toBe(201);

      // 3. Execute BOTH baseline and proposed simulations (09:30 IST = 570 min)
      const baseSimRes = await app.inject({
        method: 'POST',
        url: '/api/v1/simulations',
        payload: {
          projectId: project.id,
          scenarioId: baselineScenarioId,
          timeOfDayMinutes: 570,
        },
      });
      expect(baseSimRes.statusCode).toBe(202);
      const baselineSimId: string = baseSimRes.json().data.id;
      expect(baseSimRes.json().data.status).toBe('completed');

      const propSimRes = await app.inject({
        method: 'POST',
        url: '/api/v1/simulations',
        payload: {
          projectId: project.id,
          scenarioId: proposedScenarioId,
          timeOfDayMinutes: 570,
        },
      });
      expect(propSimRes.statusCode).toBe(202);
      const proposedSimId: string = propSimRes.json().data.id;
      expect(propSimRes.json().data.status).toBe('completed');

      // 4. Generate Impact Assessment v1
      const assessRes = await app.inject({
        method: 'POST',
        url: `/api/v1/projects/${project.id}/assessments`,
        payload: {
          baselineScenarioId,
          proposedScenarioId,
          baselineSimulationId: baselineSimId,
          proposedSimulationId: proposedSimId,
        },
      });
      expect(assessRes.statusCode).toBe(201);
      const assessment1 = assessRes.json().data;
      expect(assessment1.assessmentVersion).toBe(1);
      expect(assessment1.roadImpacts.length).toBeGreaterThan(0);
      expect(assessment1.junctionImpacts.length).toBeGreaterThan(0);
      expect(assessment1.capexEstimate.currency).toBe('INR');
      expect(assessment1.capexEstimate.totalCapexInr.expected).toBeGreaterThan(0);

      // 5. Regenerating creates assessmentVersion = 2 without overwriting v1
      const assessRes2 = await app.inject({
        method: 'POST',
        url: `/api/v1/projects/${project.id}/assessments`,
        payload: {
          baselineScenarioId,
          proposedScenarioId,
          baselineSimulationId: baselineSimId,
          proposedSimulationId: proposedSimId,
        },
      });
      expect(assessRes2.statusCode).toBe(201);
      expect(assessRes2.json().data.assessmentVersion).toBe(2);

      // 6. Retrieve assessment & project assessment history
      const getAssess = await app.inject({
        method: 'GET',
        url: `/api/v1/assessments/${assessment1.id}`,
      });
      expect(getAssess.statusCode).toBe(200);
      expect(getAssess.json().data.id).toBe(assessment1.id);

      const listAssess = await app.inject({
        method: 'GET',
        url: `/api/v1/projects/${project.id}/assessments`,
      });
      expect(listAssess.statusCode).toBe(200);
      expect(listAssess.json().data.length).toBe(2);

      // 7. Generate & download PDF report
      const pdfGenRes = await app.inject({
        method: 'POST',
        url: `/api/v1/assessments/${assessment1.id}/reports`,
        payload: {
          format: 'pdf',
          title: 'HITEC City Bus Priority — Authority DPR Assessment',
        },
      });
      expect(pdfGenRes.statusCode).toBe(201);
      const pdfReport = pdfGenRes.json().data;
      expect(pdfReport.format).toBe('pdf');
      expect(pdfReport.byteSize).toBeGreaterThan(1000);

      const pdfDownload = await app.inject({
        method: 'GET',
        url: `/api/v1/reports/${pdfReport.id}/download`,
      });
      expect(pdfDownload.statusCode).toBe(200);
      expect(pdfDownload.headers['content-type']).toContain('application/pdf');
      expect(pdfDownload.rawPayload.toString('latin1').startsWith('%PDF-1.4')).toBe(true);

      // 8. Generate & download JSON report
      const jsonGenRes = await app.inject({
        method: 'POST',
        url: `/api/v1/assessments/${assessment1.id}/reports`,
        payload: {
          format: 'json',
        },
      });
      expect(jsonGenRes.statusCode).toBe(201);
      const jsonReport = jsonGenRes.json().data;

      const jsonDownload = await app.inject({
        method: 'GET',
        url: `/api/v1/reports/${jsonReport.id}/download`,
      });
      expect(jsonDownload.statusCode).toBe(200);
      expect(jsonDownload.headers['content-type']).toContain('application/json');
      const parsedJson = JSON.parse(jsonDownload.rawPayload.toString('utf-8'));
      expect(parsedJson.schemaVersion).toBe('1.0.0');
      expect(parsedJson.assessment.id).toBe(assessment1.id);

      // 9. List project report history
      const listReports = await app.inject({
        method: 'GET',
        url: `/api/v1/projects/${project.id}/reports`,
      });
      expect(listReports.statusCode).toBe(200);
      expect(listReports.json().data.length).toBe(2);
    },
    45000
  );
});
