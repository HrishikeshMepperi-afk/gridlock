import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  intersections,
  interventions,
  planningProjects,
  roads,
  scenarios,
  simulationResults,
  simulations,
} from '../../db/schema/index.js';
import type { GeoJsonLineString, GeoJsonPoint, Intersection, Road, RoadType, JunctionType, TrafficFlow } from '../../types/network.js';
import type {
  HourlyTrafficPoint,
  Intervention,
  InterventionType,
  SimulationInput,
  SimulationStatus,
  TrafficMetrics,
} from '../../types/simulation.js';
import { AppError, DatabaseError, NotFoundError } from '../../utils/errors.js';

export interface SimulationContext {
  cityId: string;
  projectId: string;
  scenarioId: string;
  scenarioVersion: number;
  roads: Road[];
  intersections: Intersection[];
  interventions: Intervention[];
}

export interface SimulationRowDto {
  id: string;
  projectId: string;
  scenarioId: string;
  triggeredById: string | null;
  engineVersion: string;
  status: SimulationStatus;
  progress: number;
  currentPhase: string;
  timeOfDayMinutes: number;
  inputConfig: SimulationInput | null;
  startedAt: string | null;
  completedAt: string | null;
  elapsedMs: number | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

function toDto(row: typeof simulations.$inferSelect): SimulationRowDto {
  return {
    id: row.id,
    projectId: row.projectId,
    scenarioId: row.scenarioId,
    triggeredById: row.triggeredById,
    engineVersion: row.engineVersion,
    status: row.status as SimulationStatus,
    progress: row.progress,
    currentPhase: row.currentPhase,
    timeOfDayMinutes: row.timeOfDayMinutes,
    inputConfig: row.inputConfig ?? null,
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    elapsedMs: row.elapsedMs ?? null,
    errorMessage: row.errorMessage ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function wrapDbError(err: unknown, context: string): never {
  if (err instanceof AppError) throw err;
  const detail = err instanceof Error ? err.message : 'Unknown database error';
  throw new DatabaseError(`${context}: ${detail}`);
}

export async function loadSimulationContext(
  projectId: string,
  scenarioId: string
): Promise<SimulationContext> {
  try {
    const [project] = await db
      .select()
      .from(planningProjects)
      .where(eq(planningProjects.id, projectId))
      .limit(1);

    if (!project) {
      throw new NotFoundError('Planning project', projectId);
    }

    const [scenario] = await db
      .select()
      .from(scenarios)
      .where(and(eq(scenarios.id, scenarioId), eq(scenarios.projectId, projectId)))
      .limit(1);

    if (!scenario) {
      throw new NotFoundError('Scenario', scenarioId);
    }

    const [roadRows, intersectionRows, interventionRows] = await Promise.all([
      db
        .select({
          id: roads.id,
          cityId: roads.cityId,
          osmWayId: roads.osmWayId,
          name: roads.name,
          locality: roads.locality,
          roadType: roads.roadType,
          lanes: roads.lanes,
          carriagewayWidthM: roads.carriagewayWidthM,
          footpathWidthM: roads.footpathWidthM,
          speedLimitKmh: roads.speedLimitKmh,
          lengthMeters: roads.lengthMeters,
          geometryJson: sql<string>`ST_AsGeoJSON(${roads.geometry})`,
          baseVolumeVph: roads.baseVolumeVph,
          baseSpeedKmh: roads.baseSpeedKmh,
          baseCongestionScore: roads.baseCongestionScore,
          baseComposition: roads.baseComposition,
          hasBusRoute: roads.hasBusRoute,
          hasMetroAlignment: roads.hasMetroAlignment,
          busRidershipDaily: roads.busRidershipDaily,
          oneWay: roads.oneWay,
          createdAt: roads.createdAt,
          updatedAt: roads.updatedAt,
        })
        .from(roads)
        .where(eq(roads.cityId, project.cityId)),
      db
        .select({
          id: intersections.id,
          cityId: intersections.cityId,
          osmNodeId: intersections.osmNodeId,
          name: intersections.name,
          locality: intersections.locality,
          junctionType: intersections.junctionType,
          geometryJson: sql<string>`ST_AsGeoJSON(${intersections.geometry})`,
          connectedRoadIds: intersections.connectedRoadIds,
          hasTrafficSignal: intersections.hasTrafficSignal,
          signalTiming: intersections.signalTiming,
          avgDelaySec: intersections.avgDelaySec,
          queueLengthMeters: intersections.queueLengthMeters,
          pedestrianVolumePph: intersections.pedestrianVolumePph,
          hasPedestrianCrossing: intersections.hasPedestrianCrossing,
          createdAt: intersections.createdAt,
          updatedAt: intersections.updatedAt,
        })
        .from(intersections)
        .where(eq(intersections.cityId, project.cityId)),
      db
        .select()
        .from(interventions)
        .where(
          and(
            eq(interventions.scenarioId, scenarioId),
            eq(interventions.enabled, true)
          )
        ),
    ]);

    return {
      cityId: project.cityId,
      projectId,
      scenarioId,
      scenarioVersion: scenario.version,
      roads: roadRows.map((r) => ({
        id: r.id,
        cityId: r.cityId,
        osmWayId: r.osmWayId,
        name: r.name,
        locality: r.locality,
        roadType: r.roadType as RoadType,
        lanes: r.lanes,
        carriagewayWidthM: r.carriagewayWidthM,
        footpathWidthM: r.footpathWidthM,
        speedLimitKmh: r.speedLimitKmh,
        lengthMeters: r.lengthMeters,
        geometry: JSON.parse(r.geometryJson) as GeoJsonLineString,
        baseVolumeVph: r.baseVolumeVph,
        baseSpeedKmh: r.baseSpeedKmh,
        baseCongestionScore: r.baseCongestionScore,
        baseComposition: r.baseComposition,
        hasBusRoute: r.hasBusRoute,
        hasMetroAlignment: r.hasMetroAlignment,
        busRidershipDaily: r.busRidershipDaily,
        oneWay: r.oneWay,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
      intersections: intersectionRows.map((i) => ({
        id: i.id,
        cityId: i.cityId,
        osmNodeId: i.osmNodeId,
        name: i.name,
        locality: i.locality,
        junctionType: i.junctionType as JunctionType,
        geometry: JSON.parse(i.geometryJson) as GeoJsonPoint,
        connectedRoadIds: i.connectedRoadIds,
        hasTrafficSignal: i.hasTrafficSignal,
        signalTiming: i.signalTiming,
        avgDelaySec: i.avgDelaySec,
        queueLengthMeters: i.queueLengthMeters,
        pedestrianVolumePph: i.pedestrianVolumePph,
        hasPedestrianCrossing: i.hasPedestrianCrossing,
        createdAt: i.createdAt.toISOString(),
        updatedAt: i.updatedAt.toISOString(),
      })),
      interventions: interventionRows.map((m) => ({
        id: m.id,
        scenarioId: m.scenarioId,
        targetType: m.targetType as 'road' | 'intersection',
        roadId: m.roadId,
        intersectionId: m.intersectionId,
        targetName: m.targetName,
        type: m.type as InterventionType,
        label: m.label,
        summary: m.summary,
        enabled: m.enabled,
        estimatedCostInrLakhs: m.estimatedCostInrLakhs,
        config: m.config,
        createdById: m.createdById,
        createdAt: m.createdAt.toISOString(),
        updatedAt: m.updatedAt.toISOString(),
      })),
    };
  } catch (err) {
    wrapDbError(err, 'Failed to load simulation context');
  }
}

export async function createQueuedSimulation(params: {
  projectId: string;
  scenarioId: string;
  timeOfDayMinutes: number;
  inputConfig: SimulationInput;
}): Promise<SimulationRowDto> {
  try {
    const [inserted] = await db
      .insert(simulations)
      .values({
        projectId: params.projectId,
        scenarioId: params.scenarioId,
        status: 'queued',
        progress: 0,
        currentPhase: 'Queued',
        timeOfDayMinutes: params.timeOfDayMinutes,
        inputConfig: params.inputConfig,
      })
      .returning();

    if (!inserted) {
      throw new DatabaseError('Insert into simulations returned no row');
    }
    return toDto(inserted);
  } catch (err) {
    wrapDbError(err, 'Failed to create simulation record');
  }
}

export async function markSimulationRunning(simulationId: string): Promise<void> {
  try {
    await db
      .update(simulations)
      .set({
        status: 'running',
        progress: 25,
        currentPhase: 'Running IRC-106 Frank-Wolfe user equilibrium',
        startedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(simulations.id, simulationId));
  } catch (err) {
    wrapDbError(err, 'Failed to update simulation status to running');
  }
}

export async function completeSimulation(params: {
  simulationId: string;
  scenarioId: string;
  timeOfDayMinutes: number;
  elapsedMs: number;
  roadFlows: Record<string, TrafficFlow>;
  aggregateMetrics: TrafficMetrics;
  hourlySeries: HourlyTrafficPoint[];
}): Promise<SimulationRowDto> {
  try {
    return await db.transaction(async (tx) => {
      await tx.insert(simulationResults).values({
        simulationId: params.simulationId,
        scenarioId: params.scenarioId,
        timeOfDayMinutes: params.timeOfDayMinutes,
        roadFlows: params.roadFlows,
        aggregateMetrics: params.aggregateMetrics,
        hourlySeries: params.hourlySeries,
      });

      const now = new Date();
      const [updated] = await tx
        .update(simulations)
        .set({
          status: 'completed',
          progress: 100,
          currentPhase: 'Completed',
          completedAt: now,
          elapsedMs: params.elapsedMs,
          updatedAt: now,
        })
        .where(eq(simulations.id, params.simulationId))
        .returning();

      if (!updated) {
        throw new DatabaseError('Failed to finalize simulation record');
      }
      return toDto(updated);
    });
  } catch (err) {
    wrapDbError(err, 'Failed to persist simulation results');
  }
}

export async function failSimulation(
  simulationId: string,
  elapsedMs: number,
  errorMessage: string
): Promise<void> {
  try {
    const now = new Date();
    await db
      .update(simulations)
      .set({
        status: 'failed',
        currentPhase: 'Failed',
        completedAt: now,
        elapsedMs,
        errorMessage,
        updatedAt: now,
      })
      .where(eq(simulations.id, simulationId));
  } catch {
    // Best-effort status update on failure path so original error surfaces
  }
}
