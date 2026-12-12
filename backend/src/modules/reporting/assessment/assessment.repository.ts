import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../../db/client.js';
import {
  capexAssumptions,
  cities,
  impactAssessments,
  intersections,
  interventions,
  planningProjects,
  roads,
  scenarios,
  simulationResults,
  simulations,
} from '../../../db/schema/index.js';
import type {
  GeoJsonLineString,
  GeoJsonPoint,
  Intersection,
  JunctionType,
  Road,
  RoadType,
} from '../../../types/network.js';
import type {
  AssessmentStatus,
  AssessmentSummaryReport,
  CapexEstimate,
  ImpactAssessment,
  InterventionType,
  JunctionImpact,
  NetworkImpactSummary,
  RoadImpact,
  SimulationAssumptionsMetadata,
  TrafficMetrics,
} from '../../../types/simulation.js';
import { AppError, DatabaseError, NotFoundError } from '../../../utils/errors.js';
import { DEFAULT_CAPEX_UNIT_COSTS, mergeUnitCostSchedule } from './capex.service.js';
import type {
  AssessmentComputationContext,
  CapexUnitCostSchedule,
  GenerateImpactAssessmentInput,
  PaginatedReportingResult,
} from '../types/reporting.types.js';

function wrapDbError(err: unknown, context: string): never {
  if (err instanceof AppError) throw err;
  const msg = err instanceof Error ? err.message : 'Unknown database error';
  throw new DatabaseError(`${context}: ${msg}`);
}

function mapAssessmentRow(
  row: typeof impactAssessments.$inferSelect
): ImpactAssessment {
  return {
    id: row.id,
    projectId: row.projectId ?? '',
    simulationId: row.simulationId,
    scenarioId: row.scenarioId,
    baselineScenarioId: row.baselineScenarioId ?? row.scenarioId,
    proposedScenarioId: row.proposedScenarioId ?? row.scenarioId,
    baselineSimulationId: row.baselineSimulationId ?? row.simulationId,
    proposedSimulationId: row.proposedSimulationId ?? row.simulationId,
    baselineResultId: row.baselineResultId ?? '',
    proposedResultId: row.proposedResultId ?? '',
    status: row.status as AssessmentStatus,
    assessmentVersion: row.assessmentVersion,
    assessedAt: row.assessedAt.toISOString(),
    simulationAssumptions: row.simulationAssumptions,
    baselineMetrics: row.baselineMetrics,
    modifiedMetrics: row.modifiedMetrics,
    networkImpact: row.networkImpact,
    roadImpacts: row.roadImpacts,
    junctionImpacts: row.junctionImpacts,
    capexEstimate: row.capexEstimate,
    summary: row.summaryReport,
    positiveFindings: row.positiveFindings,
    spilloverRisks: row.spilloverRisks,
    recommendedMitigations: row.recommendedMitigations,
    dataLimitations: row.dataLimitations,
    estimatedCapexInrCrore: row.estimatedCapexInrCrore,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class AssessmentRepository {
  async loadComputationContext(
    input: GenerateImpactAssessmentInput
  ): Promise<AssessmentComputationContext> {
    try {
      const [projectRow] = await db
        .select({
          id: planningProjects.id,
          code: planningProjects.code,
          name: planningProjects.name,
          description: planningProjects.description,
          cityId: planningProjects.cityId,
          locality: planningProjects.locality,
          studyArea: planningProjects.studyArea,
          authority: planningProjects.authority,
          cityName: cities.name,
          cityState: cities.state,
        })
        .from(planningProjects)
        .innerJoin(cities, eq(planningProjects.cityId, cities.id))
        .where(eq(planningProjects.id, input.projectId))
        .limit(1);

      if (!projectRow) {
        throw new NotFoundError('Planning project', input.projectId);
      }

      const [
        baselineScenarioRows,
        proposedScenarioRows,
        baselineSimRows,
        proposedSimRows,
        baselineResRows,
        proposedResRows,
      ] = await Promise.all([
        db
          .select()
          .from(scenarios)
          .where(eq(scenarios.id, input.baselineScenarioId))
          .limit(1),
        db
          .select()
          .from(scenarios)
          .where(eq(scenarios.id, input.proposedScenarioId))
          .limit(1),
        db
          .select()
          .from(simulations)
          .where(eq(simulations.id, input.baselineSimulationId))
          .limit(1),
        db
          .select()
          .from(simulations)
          .where(eq(simulations.id, input.proposedSimulationId))
          .limit(1),
        db
          .select()
          .from(simulationResults)
          .where(eq(simulationResults.simulationId, input.baselineSimulationId))
          .orderBy(desc(simulationResults.createdAt))
          .limit(1),
        db
          .select()
          .from(simulationResults)
          .where(eq(simulationResults.simulationId, input.proposedSimulationId))
          .orderBy(desc(simulationResults.createdAt))
          .limit(1),
      ]);

      const baselineScenario = baselineScenarioRows[0];
      if (!baselineScenario) {
        throw new NotFoundError('Baseline scenario', input.baselineScenarioId);
      }
      const proposedScenario = proposedScenarioRows[0];
      if (!proposedScenario) {
        throw new NotFoundError('Proposed scenario', input.proposedScenarioId);
      }
      const baselineSim = baselineSimRows[0];
      if (!baselineSim) {
        throw new NotFoundError('Baseline simulation', input.baselineSimulationId);
      }
      const proposedSim = proposedSimRows[0];
      if (!proposedSim) {
        throw new NotFoundError('Proposed simulation', input.proposedSimulationId);
      }
      const baselineRes = baselineResRows[0];
      if (!baselineRes) {
        throw new NotFoundError(
          'Baseline simulation result for simulation',
          input.baselineSimulationId
        );
      }
      const proposedRes = proposedResRows[0];
      if (!proposedRes) {
        throw new NotFoundError(
          'Proposed simulation result for simulation',
          input.proposedSimulationId
        );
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
          .where(eq(roads.cityId, projectRow.cityId)),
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
          .where(eq(intersections.cityId, projectRow.cityId)),
        db
          .select()
          .from(interventions)
          .where(eq(interventions.scenarioId, input.proposedScenarioId)),
      ]);

      return {
        project: {
          id: projectRow.id,
          code: projectRow.code,
          name: projectRow.name,
          description: projectRow.description,
          cityId: projectRow.cityId,
          cityName: projectRow.cityName,
          cityState: projectRow.cityState,
          locality: projectRow.locality,
          studyArea: projectRow.studyArea || projectRow.locality,
          authority: projectRow.authority,
        },
        baselineScenario: {
          id: baselineScenario.id,
          projectId: baselineScenario.projectId,
          name: baselineScenario.name,
          description: baselineScenario.description,
          isBaseline: baselineScenario.isBaseline,
          status: baselineScenario.status,
          version: baselineScenario.version,
        },
        proposedScenario: {
          id: proposedScenario.id,
          projectId: proposedScenario.projectId,
          name: proposedScenario.name,
          description: proposedScenario.description,
          isBaseline: proposedScenario.isBaseline,
          status: proposedScenario.status,
          version: proposedScenario.version,
        },
        baselineSimulation: {
          id: baselineSim.id,
          projectId: baselineSim.projectId,
          scenarioId: baselineSim.scenarioId,
          engineVersion: baselineSim.engineVersion,
          status: baselineSim.status,
          timeOfDayMinutes: baselineSim.timeOfDayMinutes,
          inputConfig: baselineSim.inputConfig ?? null,
          completedAt: baselineSim.completedAt ? baselineSim.completedAt.toISOString() : null,
        },
        proposedSimulation: {
          id: proposedSim.id,
          projectId: proposedSim.projectId,
          scenarioId: proposedSim.scenarioId,
          engineVersion: proposedSim.engineVersion,
          status: proposedSim.status,
          timeOfDayMinutes: proposedSim.timeOfDayMinutes,
          inputConfig: proposedSim.inputConfig ?? null,
          completedAt: proposedSim.completedAt ? proposedSim.completedAt.toISOString() : null,
        },
        baselineResult: {
          id: baselineRes.id,
          simulationId: baselineRes.simulationId,
          scenarioId: baselineRes.scenarioId,
          timeOfDayMinutes: baselineRes.timeOfDayMinutes,
          roadFlows: baselineRes.roadFlows,
          aggregateMetrics: baselineRes.aggregateMetrics,
          hourlySeries: baselineRes.hourlySeries,
          createdAt: baselineRes.createdAt.toISOString(),
        },
        proposedResult: {
          id: proposedRes.id,
          simulationId: proposedRes.simulationId,
          scenarioId: proposedRes.scenarioId,
          timeOfDayMinutes: proposedRes.timeOfDayMinutes,
          roadFlows: proposedRes.roadFlows,
          aggregateMetrics: proposedRes.aggregateMetrics,
          hourlySeries: proposedRes.hourlySeries,
          createdAt: proposedRes.createdAt.toISOString(),
        },
        roads: roadRows.map<Road>((r) => ({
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
        intersections: intersectionRows.map<Intersection>((i) => ({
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
      wrapDbError(err, 'Failed to load assessment computation context');
    }
  }

  async resolveCapexSchedule(
    version?: string,
    customOverrides?: Partial<CapexUnitCostSchedule>
  ): Promise<CapexUnitCostSchedule> {
    try {
      let baseSchedule = DEFAULT_CAPEX_UNIT_COSTS;
      if (version) {
        const [row] = await db
          .select()
          .from(capexAssumptions)
          .where(eq(capexAssumptions.version, version))
          .limit(1);
        if (row && row.unitCosts) {
          baseSchedule = mergeUnitCostSchedule(
            DEFAULT_CAPEX_UNIT_COSTS,
            row.unitCosts as Partial<CapexUnitCostSchedule>
          );
          baseSchedule = {
            ...baseSchedule,
            version: row.version,
            description: row.description,
          };
        }
      } else {
        const [defaultRow] = await db
          .select()
          .from(capexAssumptions)
          .where(eq(capexAssumptions.isDefault, true))
          .limit(1);
        if (defaultRow && defaultRow.unitCosts) {
          baseSchedule = mergeUnitCostSchedule(
            DEFAULT_CAPEX_UNIT_COSTS,
            defaultRow.unitCosts as Partial<CapexUnitCostSchedule>
          );
          baseSchedule = {
            ...baseSchedule,
            version: defaultRow.version,
            description: defaultRow.description,
          };
        }
      }

      return mergeUnitCostSchedule(baseSchedule, customOverrides);
    } catch {
      return mergeUnitCostSchedule(DEFAULT_CAPEX_UNIT_COSTS, customOverrides);
    }
  }

  async persistAssessment(params: {
    projectId: string;
    baselineScenarioId: string;
    proposedScenarioId: string;
    baselineSimulationId: string;
    proposedSimulationId: string;
    baselineResultId: string;
    proposedResultId: string;
    simulationAssumptions: SimulationAssumptionsMetadata;
    baselineMetrics: TrafficMetrics;
    modifiedMetrics: TrafficMetrics;
    networkImpact: NetworkImpactSummary;
    roadImpacts: RoadImpact[];
    junctionImpacts: JunctionImpact[];
    capexEstimate: CapexEstimate;
    summaryReport: AssessmentSummaryReport;
    positiveFindings: string[];
    spilloverRisks: string[];
    recommendedMitigations: string[];
    dataLimitations: string[];
  }): Promise<ImpactAssessment> {
    try {
      return await db.transaction(async (tx) => {
        const [versionRow] = await tx
          .select({
            maxVersion: sql<number>`COALESCE(MAX(${impactAssessments.assessmentVersion}), 0)::int`,
          })
          .from(impactAssessments)
          .where(
            and(
              eq(impactAssessments.projectId, params.projectId),
              eq(impactAssessments.proposedScenarioId, params.proposedScenarioId)
            )
          );

        const nextVersion = (versionRow?.maxVersion ?? 0) + 1;
        const now = new Date();

        const [inserted] = await tx
          .insert(impactAssessments)
          .values({
            projectId: params.projectId,
            simulationId: params.proposedSimulationId,
            scenarioId: params.proposedScenarioId,
            baselineScenarioId: params.baselineScenarioId,
            proposedScenarioId: params.proposedScenarioId,
            baselineSimulationId: params.baselineSimulationId,
            proposedSimulationId: params.proposedSimulationId,
            baselineResultId: params.baselineResultId,
            proposedResultId: params.proposedResultId,
            status: 'completed',
            assessmentVersion: nextVersion,
            simulationAssumptions: params.simulationAssumptions,
            baselineMetrics: params.baselineMetrics,
            modifiedMetrics: params.modifiedMetrics,
            networkImpact: params.networkImpact,
            roadImpacts: params.roadImpacts,
            junctionImpacts: params.junctionImpacts,
            capexEstimate: params.capexEstimate,
            summaryReport: params.summaryReport,
            positiveFindings: params.positiveFindings,
            spilloverRisks: params.spilloverRisks,
            recommendedMitigations: params.recommendedMitigations,
            dataLimitations: params.dataLimitations,
            estimatedCapexInrCrore: params.capexEstimate.totalCapexInrCrore.expected,
            assessedAt: now,
            createdAt: now,
            updatedAt: now,
          })
          .returning();

        if (!inserted) {
          throw new DatabaseError('Insert into impact_assessments returned no row');
        }
        return mapAssessmentRow(inserted);
      });
    } catch (err) {
      wrapDbError(err, 'Failed to persist impact assessment');
    }
  }

  async findById(assessmentId: string): Promise<ImpactAssessment | null> {
    try {
      const [row] = await db
        .select()
        .from(impactAssessments)
        .where(eq(impactAssessments.id, assessmentId))
        .limit(1);
      return row ? mapAssessmentRow(row) : null;
    } catch (err) {
      wrapDbError(err, 'Failed to fetch impact assessment');
    }
  }

  async projectExists(projectId: string): Promise<boolean> {
    try {
      const [row] = await db
        .select({ id: planningProjects.id })
        .from(planningProjects)
        .where(eq(planningProjects.id, projectId))
        .limit(1);
      return Boolean(row);
    } catch (err) {
      wrapDbError(err, 'Failed to verify project existence');
    }
  }

  async listByProject(
    projectId: string,
    options: { limit: number; offset: number; proposedScenarioId?: string }
  ): Promise<PaginatedReportingResult<ImpactAssessment>> {
    try {
      const conditions = [eq(impactAssessments.projectId, projectId)];
      if (options.proposedScenarioId) {
        conditions.push(
          eq(impactAssessments.proposedScenarioId, options.proposedScenarioId)
        );
      }
      const whereClause = and(...conditions);

      const [rows, countRows] = await Promise.all([
        db
          .select()
          .from(impactAssessments)
          .where(whereClause)
          .orderBy(desc(impactAssessments.assessedAt), desc(impactAssessments.createdAt))
          .limit(options.limit)
          .offset(options.offset),
        db
          .select({ total: sql<number>`COUNT(*)::int` })
          .from(impactAssessments)
          .where(whereClause),
      ]);

      return {
        items: rows.map(mapAssessmentRow),
        total: countRows[0]?.total ?? 0,
      };
    } catch (err) {
      wrapDbError(err, 'Failed to list project impact assessments');
    }
  }
}

export const assessmentRepository = new AssessmentRepository();
