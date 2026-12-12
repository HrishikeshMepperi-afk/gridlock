import type { TriggerSimulationDto } from '../../schemas/planning.schema.js';
import type {
  CongestionLevel,
  Coordinate,
  Intersection,
  LevelOfService,
  Road,
  TrafficFlow,
} from '../../types/network.js';
import type {
  HourlyTrafficPoint,
  Intervention,
  SimulationInput,
  TrafficMetrics,
} from '../../types/simulation.js';
import { compositionToPcuPerHour } from './bpr.js';
import { solveUserEquilibrium } from './frankWolfe.js';
import {
  getIstDemandMultiplier,
  IRC106_LANE_CAPACITY_PCU_HR,
} from './irc106.constants.js';
import {
  completeSimulation,
  createQueuedSimulation,
  failSimulation,
  loadSimulationContext,
  markSimulationRunning,
  type SimulationRowDto,
} from './simulation.repository.js';
import type { OdDemand, SolverLink, SolverOutput } from './solver.types.js';

interface BuiltGraph {
  links: SolverLink[];
  demands: OdDemand[];
  roadToLinkIds: Map<string, string[]>;
  busSpeedBoostByRoad: Map<string, number>;
  junctionDelayFactorByRoad: Map<string, number>;
  safetyBoost: number;
}

function snapCoordToNode(coord: Coordinate, intersections: readonly Intersection[]): string {
  const SNAP_RADIUS_DEG = 0.0006;
  let nearestId: string | null = null;
  let bestDistSq = SNAP_RADIUS_DEG * SNAP_RADIUS_DEG;

  for (const node of intersections) {
    const [nx, ny] = node.geometry.coordinates;
    const dx = coord[0] - nx;
    const dy = coord[1] - ny;
    const dSq = dx * dx + dy * dy;
    if (dSq <= bestDistSq) {
      bestDistSq = dSq;
      nearestId = node.id;
    }
  }
  if (nearestId) return nearestId;
  return `pt:${coord[0].toFixed(4)},${coord[1].toFixed(4)}`;
}

function getCongestionLevel(vcRatio: number, isClosed: boolean): CongestionLevel {
  if (isClosed) return 'closed';
  if (vcRatio < 0.45) return 'low';
  if (vcRatio < 0.72) return 'medium';
  if (vcRatio < 0.9) return 'high';
  return 'severe';
}

function getLevelOfService(vcRatio: number, isClosed: boolean): LevelOfService {
  if (isClosed) return 'A';
  if (vcRatio < 0.35) return 'A';
  if (vcRatio < 0.55) return 'B';
  if (vcRatio < 0.72) return 'C';
  if (vcRatio < 0.85) return 'D';
  if (vcRatio < 0.96) return 'E';
  return 'F';
}

function extractInterventionParams(
  config: Intervention['config']
): Record<string, unknown> {
  const raw = config as Record<string, unknown>;
  if (raw && typeof raw.params === 'object' && raw.params !== null) {
    return raw.params as Record<string, unknown>;
  }
  return raw ?? {};
}

function buildGraphFromContext(
  roads: readonly Road[],
  intersections: readonly Intersection[],
  interventions: readonly Intervention[],
  timeOfDayMinutes: number
): BuiltGraph {
  const demandMultiplier = getIstDemandMultiplier(timeOfDayMinutes);
  const links: SolverLink[] = [];
  const demands: OdDemand[] = [];
  const roadToLinkIds = new Map<string, string[]>();
  const busSpeedBoostByRoad = new Map<string, number>();
  const junctionDelayFactorByRoad = new Map<string, number>();
  let safetyBoost = 0;

  const roadInterventions = new Map<string, Intervention[]>();
  for (const item of interventions) {
    if (item.targetType === 'road' && item.roadId) {
      const list = roadInterventions.get(item.roadId) ?? [];
      list.push(item);
      roadInterventions.set(item.roadId, list);
    } else if (item.targetType === 'intersection' && item.intersectionId) {
      const junction = intersections.find((n) => n.id === item.intersectionId);
      if (junction) {
        const params = extractInterventionParams(item.config);
        const delayMult = item.type === 'junction_redesign' ? 0.78 : 0.86;
        const hasTsp = item.type === 'signal_timing' && params.transitSignalPriority === true;
        for (const rId of junction.connectedRoadIds) {
          junctionDelayFactorByRoad.set(
            rId,
            (junctionDelayFactorByRoad.get(rId) ?? 1) * delayMult
          );
          if (hasTsp) {
            busSpeedBoostByRoad.set(rId, (busSpeedBoostByRoad.get(rId) ?? 1) * 1.18);
          }
        }
        safetyBoost += 4;
      }
    }
  }

  for (const road of roads) {
    const coords = road.geometry.coordinates;
    if (coords.length < 2) continue;

    const fromNode = snapCoordToNode(coords[0]!, intersections);
    const toNode = snapCoordToNode(coords[coords.length - 1]!, intersections);

    let effectiveLanes = Math.max(1, road.lanes);
    let freeFlowSpeedKmh = Math.max(15, road.speedLimitKmh);
    let capacityMultiplier = 1;
    let isClosed = false;
    let forceOneWay = false;
    let busBoost = busSpeedBoostByRoad.get(road.id) ?? 1;

    for (const item of roadInterventions.get(road.id) ?? []) {
      const params = extractInterventionParams(item.config);
      switch (item.type) {
        case 'road_closure':
          if (params.closureStatus === 'partial_closure') {
            capacityMultiplier *= 0.5;
          } else {
            isClosed = true;
          }
          safetyBoost += 6;
          break;
        case 'bus_lane': {
          const converted =
            typeof params.lanesAffected === 'number'
              ? params.lanesAffected
              : typeof params.lanesConverted === 'number'
                ? params.lanesConverted
                : 1;
          effectiveLanes = Math.max(1, effectiveLanes - converted);
          busBoost *= 1.42;
          break;
        }
        case 'one_way_conversion':
          forceOneWay = true;
          capacityMultiplier *= 1.15;
          break;
        case 'road_widening':
          effectiveLanes += 1;
          break;
        case 'speed_limit':
          if (typeof params.newSpeedLimitKmh === 'number') {
            freeFlowSpeedKmh = params.newSpeedLimitKmh;
          }
          if (params.noParkingEnforcement) {
            capacityMultiplier *= 1.12;
          }
          safetyBoost += 3;
          break;
        case 'parking_restriction':
          capacityMultiplier *= 1.12;
          break;
        case 'footpath_improvement':
          safetyBoost += 5;
          break;
        case 'bus_signal_priority':
          busBoost *= 1.25;
          break;
        default:
          break;
      }
    }

    const laneCap = IRC106_LANE_CAPACITY_PCU_HR[road.roadType] ?? 1400;
    const totalCapacityPcu = Math.max(400, effectiveLanes * laneCap * capacityMultiplier);
    const totalDemandPcu =
      compositionToPcuPerHour(road.baseVolumeVph, road.baseComposition) * demandMultiplier;

    const junctionFactor = junctionDelayFactorByRoad.get(road.id) ?? 1;
    const effectiveCapacity = totalCapacityPcu / junctionFactor;

    busSpeedBoostByRoad.set(road.id, busBoost);

    if (road.oneWay || forceOneWay) {
      const linkId = `${road.id}:fwd`;
      links.push({
        id: linkId,
        fromNode,
        toNode,
        lengthMeters: road.lengthMeters,
        freeFlowSpeedKmh,
        capacityPcuPerHour: effectiveCapacity,
        closed: isClosed,
      });
      roadToLinkIds.set(road.id, [linkId]);
      demands.push({ origin: fromNode, destination: toNode, pcuPerHour: totalDemandPcu });
    } else {
      const fwdId = `${road.id}:fwd`;
      const revId = `${road.id}:rev`;
      const halfCap = effectiveCapacity / 2;
      const halfDemand = totalDemandPcu / 2;
      links.push(
        {
          id: fwdId,
          fromNode,
          toNode,
          lengthMeters: road.lengthMeters,
          freeFlowSpeedKmh,
          capacityPcuPerHour: halfCap,
          closed: isClosed,
        },
        {
          id: revId,
          fromNode: toNode,
          toNode: fromNode,
          lengthMeters: road.lengthMeters,
          freeFlowSpeedKmh,
          capacityPcuPerHour: halfCap,
          closed: isClosed,
        }
      );
      roadToLinkIds.set(road.id, [fwdId, revId]);
      demands.push(
        { origin: fromNode, destination: toNode, pcuPerHour: halfDemand },
        { origin: toNode, destination: fromNode, pcuPerHour: halfDemand }
      );
    }
  }

  return {
    links,
    demands,
    roadToLinkIds,
    busSpeedBoostByRoad,
    junctionDelayFactorByRoad,
    safetyBoost,
  };
}

function buildTrafficFlowsAndMetrics(params: {
  roads: readonly Road[];
  intersections: readonly Intersection[];
  graph: BuiltGraph;
  solverOutput: SolverOutput;
  baselineOutput: SolverOutput;
  baselineGraph: BuiltGraph;
  timeOfDayMinutes: number;
}): { roadFlows: Record<string, TrafficFlow>; metrics: TrafficMetrics } {
  const {
    roads,
    intersections,
    graph,
    solverOutput,
    baselineOutput,
    baselineGraph,
    timeOfDayMinutes,
  } = params;

  const roadFlows: Record<string, TrafficFlow> = {};
  let totalSpeedSum = 0;
  let totalTwoWheelerSpeedSum = 0;
  let totalBusTimeSum = 0;
  let busRoadCount = 0;
  let totalThroughputVph = 0;
  let totalThroughputPcuHr = 0;
  let totalCongestionScore = 0;
  let congestedRoadKm = 0;
  let roadCount = 0;

  for (const road of roads) {
    const linkIds = graph.roadToLinkIds.get(road.id) ?? [];
    const baseLinkIds = baselineGraph.roadToLinkIds.get(road.id) ?? [];

    let pcuPerHour = 0;
    let capacityPcuPerHour = 0;
    let weightedSpeedNum = 0;
    let isClosed = false;

    for (const lid of linkIds) {
      const res = solverOutput.links[lid];
      const spec = graph.links.find((l) => l.id === lid);
      if (spec?.closed) isClosed = true;
      if (!res) continue;
      pcuPerHour += res.flowPcuPerHour;
      capacityPcuPerHour += res.capacityPcuPerHour;
      weightedSpeedNum += res.speedKmh * Math.max(1, res.flowPcuPerHour);
    }

    let basePcu = 0;
    let baseSpeedNum = 0;
    for (const lid of baseLinkIds) {
      const res = baselineOutput.links[lid];
      if (!res) continue;
      basePcu += res.flowPcuPerHour;
      baseSpeedNum += res.speedKmh * Math.max(1, res.flowPcuPerHour);
    }

    const avgSpeedKmh = isClosed
      ? 0
      : Number((weightedSpeedNum / Math.max(1, pcuPerHour || linkIds.length)).toFixed(1));
    const baseAvgSpeed = Number(
      (baseSpeedNum / Math.max(1, basePcu || baseLinkIds.length)).toFixed(1)
    );

    const vcRatio = capacityPcuPerHour > 0 ? pcuPerHour / capacityPcuPerHour : 0;
    const congestionScore = isClosed ? 0 : Number(Math.min(1, vcRatio).toFixed(3));
    const congestionLevel = getCongestionLevel(vcRatio, isClosed);
    const levelOfService = getLevelOfService(vcRatio, isClosed);

    const pcuPerVeh = Math.max(
      0.5,
      compositionToPcuPerHour(100, { ...road.baseComposition, cyclistPph: 0 }) / 100
    );
    const volumeVph = Math.round(pcuPerHour / pcuPerVeh);

    const twoWheelerSpeedKmh = isClosed ? 0 : Number((avgSpeedKmh * 1.12).toFixed(1));
    const busBoost = graph.busSpeedBoostByRoad.get(road.id) ?? 1;
    const busSpeedKmh = isClosed
      ? 0
      : Number((Math.max(10, avgSpeedKmh * 0.85 * busBoost)).toFixed(1));

    const volumeDeltaPct =
      basePcu > 0 ? Number((((pcuPerHour - basePcu) / basePcu) * 100).toFixed(1)) : 0;
    const speedDeltaPct =
      baseAvgSpeed > 0
        ? Number((((avgSpeedKmh - baseAvgSpeed) / baseAvgSpeed) * 100).toFixed(1))
        : 0;

    roadFlows[road.id] = {
      roadId: road.id,
      timeOfDayMinutes,
      volumeVph,
      pcuPerHour: Number(pcuPerHour.toFixed(1)),
      capacityPcuPerHour: Math.round(capacityPcuPerHour),
      avgSpeedKmh,
      twoWheelerSpeedKmh,
      busSpeedKmh,
      congestionScore,
      congestionLevel,
      levelOfService,
      composition: road.baseComposition,
      volumeDeltaPct,
      speedDeltaPct,
    };

    roadCount++;
    totalSpeedSum += avgSpeedKmh;
    totalTwoWheelerSpeedSum += twoWheelerSpeedKmh;
    totalThroughputVph += volumeVph;
    totalThroughputPcuHr += pcuPerHour;
    totalCongestionScore += congestionScore;
    if (vcRatio >= 0.72 && !isClosed) {
      congestedRoadKm += road.lengthMeters / 1000;
    }
    if (road.hasBusRoute && busSpeedKmh > 0) {
      totalBusTimeSum += (8 / busSpeedKmh) * 60;
      busRoadCount++;
    }
  }

  const avgVehicleSpeedKmh = roadCount > 0 ? Number((totalSpeedSum / roadCount).toFixed(1)) : 0;
  const twoWheelerAvgSpeedKmh =
    roadCount > 0 ? Number((totalTwoWheelerSpeedSum / roadCount).toFixed(1)) : 0;
  const congestionIndex =
    roadCount > 0 ? Math.round((totalCongestionScore / roadCount) * 100) : 0;
  const publicTransportTravelTimeMin =
    busRoadCount > 0
      ? Number((totalBusTimeSum / busRoadCount).toFixed(1))
      : avgVehicleSpeedKmh > 0
        ? Number(((8 / avgVehicleSpeedKmh) * 60).toFixed(1))
        : 0;

  const avgFootpathWidth =
    roadCount > 0
      ? roads.reduce((s, r) => s + r.footpathWidthM, 0) / roadCount
      : 1.8;
  const pedestrianSafetyScore = Math.min(
    100,
    Math.max(25, Math.round(48 + avgFootpathWidth * 10 + graph.safetyBoost - congestionIndex * 0.15))
  );

  const avgIntersectionDelaySec =
    intersections.length > 0
      ? Math.round(
          intersections.reduce((s, i) => s + i.avgDelaySec, 0) / intersections.length
        )
      : 0;

  const co2EmissionsKgPerHr = Math.round(totalThroughputPcuHr * 0.14);

  return {
    roadFlows,
    metrics: {
      avgTravelTimeMin: Number(solverOutput.avgTravelTimeMin.toFixed(2)),
      avgVehicleSpeedKmh,
      twoWheelerAvgSpeedKmh,
      totalThroughputVph,
      totalThroughputPcuHr: Math.round(totalThroughputPcuHr),
      congestionIndex,
      publicTransportTravelTimeMin,
      pedestrianSafetyScore,
      avgIntersectionDelaySec,
      congestedRoadKm: Number(congestedRoadKm.toFixed(2)),
      co2EmissionsKgPerHr,
    },
  };
}

export async function triggerSimulation(
  dto: TriggerSimulationDto
): Promise<SimulationRowDto> {
  const ctx = await loadSimulationContext(dto.projectId, dto.scenarioId);

  const inputConfig: SimulationInput = {
    projectId: dto.projectId,
    scenarioId: dto.scenarioId,
    scenarioVersion: ctx.scenarioVersion,
    cityId: ctx.cityId,
    timeOfDayMinutes: dto.timeOfDayMinutes,
    interventions: ctx.interventions,
    options: dto.options,
  };

  const simRecord = await createQueuedSimulation({
    projectId: dto.projectId,
    scenarioId: dto.scenarioId,
    timeOfDayMinutes: dto.timeOfDayMinutes,
    inputConfig,
  });

  const startedAtMs = performance.now();
  await markSimulationRunning(simRecord.id);

  try {
    const baselineGraph = buildGraphFromContext(
      ctx.roads,
      ctx.intersections,
      [],
      dto.timeOfDayMinutes
    );
    const modifiedGraph = buildGraphFromContext(
      ctx.roads,
      ctx.intersections,
      ctx.interventions,
      dto.timeOfDayMinutes
    );

    const baselineOutput = solveUserEquilibrium({
      links: baselineGraph.links,
      demands: baselineGraph.demands,
      maxIterations: dto.options?.maxIterations,
      convergenceTolerance: dto.options?.convergenceTolerance,
    });

    const modifiedOutput = solveUserEquilibrium({
      links: modifiedGraph.links,
      demands: modifiedGraph.demands,
      maxIterations: dto.options?.maxIterations,
      convergenceTolerance: dto.options?.convergenceTolerance,
    });

    const { roadFlows, metrics } = buildTrafficFlowsAndMetrics({
      roads: ctx.roads,
      intersections: ctx.intersections,
      graph: modifiedGraph,
      solverOutput: modifiedOutput,
      baselineOutput,
      baselineGraph,
      timeOfDayMinutes: dto.timeOfDayMinutes,
    });

    const hourlySeries: HourlyTrafficPoint[] = [];
    if (dto.options?.includeHourlySweep) {
      for (let h = 6; h <= 22; h += 2) {
        const mins = h * 60;
        const bG = buildGraphFromContext(ctx.roads, ctx.intersections, [], mins);
        const mG = buildGraphFromContext(
          ctx.roads,
          ctx.intersections,
          ctx.interventions,
          mins
        );
        const bOut = solveUserEquilibrium({
          links: bG.links,
          demands: bG.demands,
          maxIterations: dto.options?.maxIterations,
          convergenceTolerance: dto.options?.convergenceTolerance,
        });
        const mOut = solveUserEquilibrium({
          links: mG.links,
          demands: mG.demands,
          maxIterations: dto.options?.maxIterations,
          convergenceTolerance: dto.options?.convergenceTolerance,
        });
        const baseSnap = buildTrafficFlowsAndMetrics({
          roads: ctx.roads,
          intersections: ctx.intersections,
          graph: bG,
          solverOutput: bOut,
          baselineOutput: bOut,
          baselineGraph: bG,
          timeOfDayMinutes: mins,
        });
        const modSnap = buildTrafficFlowsAndMetrics({
          roads: ctx.roads,
          intersections: ctx.intersections,
          graph: mG,
          solverOutput: mOut,
          baselineOutput: bOut,
          baselineGraph: bG,
          timeOfDayMinutes: mins,
        });
        hourlySeries.push({
          hour: `${String(h).padStart(2, '0')}:00`,
          hourIndex: h,
          baselineVolume: baseSnap.metrics.totalThroughputPcuHr,
          modifiedVolume: modSnap.metrics.totalThroughputPcuHr,
          baselineSpeed: baseSnap.metrics.avgVehicleSpeedKmh,
          modifiedSpeed: modSnap.metrics.avgVehicleSpeedKmh,
          baselineTransitTime: baseSnap.metrics.publicTransportTravelTimeMin,
          modifiedTransitTime: modSnap.metrics.publicTransportTravelTimeMin,
        });
      }
    }

    const elapsedMs = Math.max(1, Math.round(performance.now() - startedAtMs));
    return await completeSimulation({
      simulationId: simRecord.id,
      scenarioId: dto.scenarioId,
      timeOfDayMinutes: dto.timeOfDayMinutes,
      elapsedMs,
      roadFlows,
      aggregateMetrics: metrics,
      hourlySeries,
    });
  } catch (err) {
    const elapsedMs = Math.max(1, Math.round(performance.now() - startedAtMs));
    const msg = err instanceof Error ? err.message : 'Simulation solver failed';
    await failSimulation(simRecord.id, elapsedMs, msg);
    throw err;
  }
}
