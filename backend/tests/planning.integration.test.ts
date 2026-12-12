import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { checkDatabaseHealth, closeDatabasePool, db } from '../src/db/client.js';
import { cities, intersections, roads } from '../src/db/schema/core.js';
import {
  interventions,
  planningProjects,
  scenarios,
} from '../src/db/schema/planning.js';
import { ProjectsService } from '../src/modules/planning/projects/projects.service.js';
import { ConflictError } from '../src/utils/errors.js';

const dbHealth = await checkDatabaseHealth();
const describeDb = dbHealth.status === 'connected' ? describe : describe.skip;

describeDb('Planning Module — Live PostgreSQL Integration & Transaction Suite', () => {
  let app: FastifyInstance;
  let testCityId: string;
  let testRoadId: string;
  let testIntersectionId: string;
  const createdProjectIds: string[] = [];

  beforeAll(async () => {
    app = await buildApp({ logger: false });
    await app.ready();

    const suffix = Date.now().toString(36);
    const [city] = await db
      .insert(cities)
      .values({
        slug: `test-hyd-${suffix}`,
        name: 'Hyderabad (Test)',
        state: 'Telangana',
        country: 'India',
        authorityLabel: 'GHMC · HMDA',
        availability: 'available',
        centerPoint: sql`ST_SetSRID(ST_MakePoint(78.382, 17.442), 4326)` as unknown as string,
        defaultZoom: 13.5,
        mappedRoadSegments: 10,
      })
      .returning({ id: cities.id });
    testCityId = city.id;

    const [road] = await db
      .insert(roads)
      .values({
        cityId: testCityId,
        osmWayId: `way/test-${suffix}`,
        name: 'HITEC City Main Road (Test)',
        locality: 'Madhapur',
        roadType: 'transit_corridor',
        lanes: 6,
        carriagewayWidthM: 21,
        footpathWidthM: 2.2,
        speedLimitKmh: 50,
        lengthMeters: 2140,
        geometry:
          sql`ST_SetSRID(ST_GeomFromText('LINESTRING(78.3812 17.4508, 78.3764 17.4398)'), 4326)` as unknown as string,
        baseVolumeVph: 4200,
        baseSpeedKmh: 16,
        baseCongestionScore: 0.9,
        baseComposition: {
          twoWheelerPct: 48,
          carPct: 28,
          autoRickshawPct: 14,
          busPct: 7,
          truckPct: 3,
          cyclistPph: 140,
          pedestrianPph: 3200,
        },
      })
      .returning({ id: roads.id });
    testRoadId = road.id;

    const [junction] = await db
      .insert(intersections)
      .values({
        cityId: testCityId,
        osmNodeId: `node/test-${suffix}`,
        name: 'Cyber Towers Junction (Test)',
        locality: 'HITEC City',
        junctionType: 'signalized',
        geometry:
          sql`ST_SetSRID(ST_MakePoint(78.3812, 17.4508), 4326)` as unknown as string,
        connectedRoadIds: [testRoadId],
        hasTrafficSignal: true,
        signalTiming: {
          cycleLengthSec: 120,
          greenSplitPercent: 50,
          transitSignalPriority: false,
          pedestrianPhaseSec: 22,
        },
        avgDelaySec: 65,
        queueLengthMeters: 240,
        pedestrianVolumePph: 4800,
        hasPedestrianCrossing: true,
      })
      .returning({ id: intersections.id });
    testIntersectionId = junction.id;
  }, 20000);

  afterAll(async () => {
    for (const pid of createdProjectIds) {
      await db.delete(planningProjects).where(eq(planningProjects.id, pid));
    }
    if (testCityId) {
      await db.delete(cities).where(eq(cities.id, testCityId));
    }
    await app.close();
    await closeDatabasePool();
  }, 20000);

  it('creates a project with an automatic baseline scenario atomically and supports full project CRUD', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/projects',
      payload: {
        name: 'HITEC City Bus Priority Corridor',
        description: 'Dedicated bus lane & Cyber Towers signal retiming',
        cityId: testCityId,
        studyArea: 'HITEC City – Madhapur – Gachibowli',
        locality: 'Madhapur, Hyderabad',
        authority: 'GHMC · HMDA',
        tags: ['Bus Priority', 'Signal TSP'],
      },
    });

    expect(createRes.statusCode).toBe(201);
    const created = createRes.json().data;
    createdProjectIds.push(created.id);

    expect(created.id).toBeTruthy();
    expect(created.studyArea).toBe('HITEC City – Madhapur – Gachibowli');
    expect(created.baselineScenario).toBeDefined();
    expect(created.baselineScenario.isBaseline).toBe(true);
    expect(created.baselineScenario.interventions).toEqual([]);
    expect(created.baselineScenario.version).toBe(1);

    // Retrieve project by ID
    const getRes = await app.inject({
      method: 'GET',
      url: `/api/v1/projects/${created.id}`,
    });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json().data.baselineScenario.id).toBe(created.baselineScenario.id);

    // Retrieve baseline scenario explicitly
    const baselineRes = await app.inject({
      method: 'GET',
      url: `/api/v1/projects/${created.id}/baseline`,
    });
    expect(baselineRes.statusCode).toBe(200);
    expect(baselineRes.json().data.isBaseline).toBe(true);

    // List projects with cityId filter
    const listRes = await app.inject({
      method: 'GET',
      url: `/api/v1/projects?cityId=${testCityId}&limit=10&offset=0`,
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().data.some((p: { id: string }) => p.id === created.id)).toBe(true);

    // Update project
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/projects/${created.id}`,
      payload: {
        status: 'in_progress',
        reviewStage: 'technical_review',
      },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().data.status).toBe('in_progress');
    expect(patchRes.json().data.reviewStage).toBe('technical_review');

    // Delete project (cascades baseline scenario)
    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/projects/${created.id}`,
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json().data.deleted).toBe(true);

    const checkMissing = await app.inject({
      method: 'GET',
      url: `/api/v1/projects/${created.id}`,
    });
    expect(checkMissing.statusCode).toBe(404);
  }, 25000);

  it('rolls back project creation completely if baseline scenario insertion fails', async () => {
    const rollbackCode = `ROLLBACK-${Date.now().toString(36).toUpperCase()}`;
    const failingService = new ProjectsService({
      baselineCreator: async () => {
        throw new Error('Simulated baseline creation failure');
      },
    });

    await expect(
      failingService.createProject({
        code: rollbackCode,
        name: 'Must Roll Back Project',
        description: 'Testing atomic transaction rollback',
        interventionSummary: '',
        cityId: testCityId,
        studyArea: 'Gachibowli',
        locality: 'Gachibowli',
        authority: 'HMDA',
        status: 'draft',
        reviewStage: 'draft',
        tags: [],
      })
    ).rejects.toThrow('Simulated baseline creation failure');

    // Verify zero orphan project rows remain in PostgreSQL
    const orphanRows = await db
      .select({ id: planningProjects.id })
      .from(planningProjects)
      .where(eq(planningProjects.code, rollbackCode));
    expect(orphanRows).toHaveLength(0);
  }, 20000);

  it('enforces single baseline DB index, prevents baseline deletion & baseline interventions, and enforces project-scenario isolation', async () => {
    const p1Res = await app.inject({
      method: 'POST',
      url: '/api/v1/projects',
      payload: {
        name: 'Project Alpha (Madhapur)',
        cityId: testCityId,
        studyArea: 'Madhapur',
        authority: 'GHMC',
      },
    });
    const p2Res = await app.inject({
      method: 'POST',
      url: '/api/v1/projects',
      payload: {
        name: 'Project Beta (Gachibowli)',
        cityId: testCityId,
        studyArea: 'Gachibowli',
        authority: 'HMDA',
      },
    });
    const projectA = p1Res.json().data;
    const projectB = p2Res.json().data;
    createdProjectIds.push(projectA.id, projectB.id);

    const baselineA = projectA.baselineScenario;

    // 1. DB partial unique index must block a second baseline scenario on Project A
    await expect(
      db.insert(scenarios).values({
        projectId: projectA.id,
        name: 'Illegal Second Baseline',
        isBaseline: true,
        status: 'ready',
        version: 1,
      })
    ).rejects.toThrow();

    // 2. API must prevent deleting baseline scenario
    const delBaselineRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/scenarios/${baselineA.id}`,
    });
    expect(delBaselineRes.statusCode).toBe(409);
    expect(delBaselineRes.json().error.code).toBe('CONFLICT');

    // 3. API must prevent adding interventions to baseline scenario
    const baseIntRes = await app.inject({
      method: 'POST',
      url: `/api/v1/scenarios/${baselineA.id}/interventions`,
      payload: {
        type: 'bus_lane',
        label: 'Not Allowed On Baseline',
        config: {
          roadId: testRoadId,
          direction: 'bidirectional',
          lanesAffected: 1,
          laneAllocation: 'dedicated_24h',
          enabled: true,
        },
      },
    });
    expect(baseIntRes.statusCode).toBe(409);

    // 4. PostgreSQL trigger must ALSO block direct SQL inserts onto baseline scenario
    await expect(
      db.insert(interventions).values({
        scenarioId: baselineA.id,
        targetType: 'road',
        roadId: testRoadId,
        targetName: 'Test Road',
        type: 'bus_lane',
        label: 'Direct SQL Bypass Attempt',
        config: { roadId: testRoadId },
      })
    ).rejects.toThrow();

    // 5. Create multiple proposed scenarios under Project A
    const s1Res = await app.inject({
      method: 'POST',
      url: `/api/v1/projects/${projectA.id}/scenarios`,
      payload: { name: 'Scenario A: Bus Priority', description: 'BRT option' },
    });
    const s2Res = await app.inject({
      method: 'POST',
      url: `/api/v1/projects/${projectA.id}/scenarios`,
      payload: { name: 'Scenario B: Signal Sync', description: 'Signal option' },
    });
    expect(s1Res.statusCode).toBe(201);
    expect(s2Res.statusCode).toBe(201);

    const scenarioA1 = s1Res.json().data;
    const scenarioA2 = s2Res.json().data;

    // Project A should now list 3 scenarios (1 baseline + 2 proposed)
    const listScenRes = await app.inject({
      method: 'GET',
      url: `/api/v1/projects/${projectA.id}/scenarios`,
    });
    expect(listScenRes.statusCode).toBe(200);
    expect(listScenRes.json().meta.pagination.total).toBe(3);

    // Cross-project isolation: accessing Scenario A1 through Project B must fail (404)
    const crossRes = await app.inject({
      method: 'GET',
      url: `/api/v1/projects/${projectB.id}/scenarios/${scenarioA1.id}`,
    });
    expect(crossRes.statusCode).toBe(404);

    // Cross-project intervention attachment guard (mismatched projectId in body)
    const mismatchRes = await app.inject({
      method: 'POST',
      url: `/api/v1/scenarios/${scenarioA1.id}/interventions`,
      payload: {
        projectId: projectB.id,
        type: 'bus_lane',
        label: 'Mismatched Project Attempt',
        config: {
          roadId: testRoadId,
          direction: 'inbound',
          lanesAffected: 1,
          laneAllocation: 'curbside',
          enabled: true,
        },
      },
    });
    expect(mismatchRes.statusCode).toBe(409);

    // Deleting a proposed scenario succeeds
    const delPropRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/scenarios/${scenarioA2.id}`,
    });
    expect(delPropRes.statusCode).toBe(200);
  }, 25000);

  it('supports all 4 intervention types, scenario versioning, archived lock, and simulation-input handoff', async () => {
    const projRes = await app.inject({
      method: 'POST',
      url: '/api/v1/projects',
      payload: {
        name: 'HITEC Full Intervention Suite',
        cityId: testCityId,
        studyArea: 'HITEC City',
        authority: 'GHMC',
      },
    });
    const project = projRes.json().data;
    createdProjectIds.push(project.id);

    const scenRes = await app.inject({
      method: 'POST',
      url: `/api/v1/projects/${project.id}/scenarios`,
      payload: { name: 'Scenario 1: Combined Interventions' },
    });
    const scenario = scenRes.json().data;
    expect(scenario.version).toBe(1);

    // 1. Bus lane
    const r1 = await app.inject({
      method: 'POST',
      url: `/api/v1/scenarios/${scenario.id}/interventions`,
      payload: {
        type: 'bus_lane',
        label: 'TGSRTC Dedicated Lane',
        estimatedCostInrLakhs: 185,
        config: {
          roadId: testRoadId,
          direction: 'bidirectional',
          lanesAffected: 1,
          laneAllocation: 'dedicated_24h',
          enabled: true,
        },
      },
    });
    expect(r1.statusCode).toBe(201);
    const busLaneItem = r1.json().data;

    // 2. Road closure
    const r2 = await app.inject({
      method: 'POST',
      url: `/api/v1/scenarios/${scenario.id}/interventions`,
      payload: {
        type: 'road_closure',
        label: 'Peak Pedestrian Restriction',
        config: {
          roadId: testRoadId,
          closureStatus: 'peak_hours',
          reason: 'Metro station pedestrian safety',
        },
      },
    });
    expect(r2.statusCode).toBe(201);

    // 3. One-way road modification
    const r3 = await app.inject({
      method: 'POST',
      url: `/api/v1/scenarios/${scenario.id}/interventions`,
      payload: {
        type: 'one_way_conversion',
        label: 'One-Way Circulation Loop',
        config: {
          roadId: testRoadId,
          newDirection: 'southbound',
          previousDirection: 'bidirectional',
        },
      },
    });
    expect(r3.statusCode).toBe(201);

    // 4. Traffic signal timing
    const r4 = await app.inject({
      method: 'POST',
      url: `/api/v1/scenarios/${scenario.id}/interventions`,
      payload: {
        type: 'signal_timing',
        label: 'Cyber Towers Signal Retiming',
        estimatedCostInrLakhs: 52,
        config: {
          intersectionId: testIntersectionId,
          phases: [
            {
              phaseName: 'Main Corridor',
              approachIds: ['north', 'south'],
              greenDurationSec: 50,
              yellowDurationSec: 4,
              redDurationSec: 41,
            },
          ],
          greenDurationSec: 50,
          yellowDurationSec: 4,
          redDurationSec: 41,
          transitSignalPriority: true,
        },
      },
    });
    expect(r4.statusCode).toBe(201);

    // Verify list, get, update, delete on interventions
    const listIntRes = await app.inject({
      method: 'GET',
      url: `/api/v1/scenarios/${scenario.id}/interventions`,
    });
    expect(listIntRes.statusCode).toBe(200);
    expect(listIntRes.json().data).toHaveLength(4);

    const getIntRes = await app.inject({
      method: 'GET',
      url: `/api/v1/interventions/${busLaneItem.id}`,
    });
    expect(getIntRes.statusCode).toBe(200);

    const patchIntRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/interventions/${busLaneItem.id}`,
      payload: {
        label: 'TGSRTC 24h Bus Priority Lane',
        config: {
          roadId: testRoadId,
          direction: 'bidirectional',
          lanesAffected: 2,
          laneAllocation: 'median',
          enabled: true,
        },
      },
    });
    expect(patchIntRes.statusCode).toBe(200);
    expect(patchIntRes.json().data.config.lanesAffected).toBe(2);

    // Simulation input service endpoint returns exact bumped scenario version (1 + 4 creates + 1 update = 6)
    const simPkgRes = await app.inject({
      method: 'GET',
      url: `/api/v1/scenarios/${scenario.id}/simulation-input?timeOfDayMinutes=570`,
    });
    expect(simPkgRes.statusCode).toBe(200);
    const pkg = simPkgRes.json().data;
    expect(pkg.scenario.version).toBe(6);
    expect(pkg.simulationInput.scenarioVersion).toBe(6);
    expect(pkg.referencedRoadIds).toContain(testRoadId);
    expect(pkg.referencedIntersectionIds).toContain(testIntersectionId);
    expect(pkg.interventions).toHaveLength(4);

    // Delete one intervention
    const delIntRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/interventions/${r3.json().data.id}`,
    });
    expect(delIntRes.statusCode).toBe(200);

    // Archive scenario -> further modifications MUST be rejected (409)
    const archiveRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/scenarios/${scenario.id}`,
      payload: { status: 'archived' },
    });
    expect(archiveRes.statusCode).toBe(200);
    expect(archiveRes.json().data.status).toBe('archived');

    const blockedAdd = await app.inject({
      method: 'POST',
      url: `/api/v1/scenarios/${scenario.id}/interventions`,
      payload: {
        type: 'road_closure',
        label: 'Blocked on Archived',
        config: { roadId: testRoadId, closureStatus: 'full_closure' },
      },
    });
    expect(blockedAdd.statusCode).toBe(409);

    const blockedPatch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/interventions/${busLaneItem.id}`,
      payload: { enabled: false },
    });
    expect(blockedPatch.statusCode).toBe(409);

    const blockedDelete = await app.inject({
      method: 'DELETE',
      url: `/api/v1/interventions/${busLaneItem.id}`,
    });
    expect(blockedDelete.statusCode).toBe(409);

    const blockedScenPatch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/scenarios/${scenario.id}`,
      payload: { name: 'Cannot Rename Archived' },
    });
    expect(blockedScenPatch.statusCode).toBe(409);

    expect(ConflictError).toBeDefined();
  }, 25000);
});
