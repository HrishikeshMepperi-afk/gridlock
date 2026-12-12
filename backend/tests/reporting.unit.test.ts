import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import type { Intersection, Road, TrafficFlow } from '../src/types/network.js';
import type {
  Intervention,
  SimulationResult,
  TrafficMetrics,
} from '../src/types/simulation.js';
import {
  buildMetricComparison,
  computeAbsoluteChange,
  computePercentageChange,
} from '../src/modules/reporting/calculators/percentage-change.calculator.js';
import { computeRoadTravelTimeMin } from '../src/modules/reporting/calculators/travel-time.calculator.js';
import { computeRoadImpacts } from '../src/modules/reporting/assessment/road-impact.service.js';
import { computeJunctionImpacts } from '../src/modules/reporting/assessment/junction-impact.service.js';
import { computeNetworkImpact } from '../src/modules/reporting/assessment/network-impact.service.js';
import {
  calculateCapexEstimate,
  DEFAULT_CAPEX_UNIT_COSTS,
  formatInrDisplay,
  mergeUnitCostSchedule,
} from '../src/modules/reporting/assessment/capex.service.js';
import { computeImpactAssessmentFromContext } from '../src/modules/reporting/assessment/assessment.service.js';
import { exportAssessmentToJson } from '../src/modules/reporting/exporters/json.exporter.js';
import { exportAssessmentToPdf } from '../src/modules/reporting/exporters/pdf.exporter.js';
import { validateSimulationCompatibility } from '../src/modules/reporting/validators/reporting.validator.js';
import { assessmentRepository } from '../src/modules/reporting/assessment/assessment.repository.js';
import { reportsRepository } from '../src/modules/reporting/reports/reports.repository.js';
import type {
  AssessmentComputationContext,
  ReportExportContext,
  StoredReportRecord,
} from '../src/modules/reporting/types/reporting.types.js';

const PROJECT_ID = '10000000-0000-4000-8000-000000000001';
const CITY_ID = '10000000-0000-4000-8000-000000000002';
const BASE_SCENARIO_ID = '20000000-0000-4000-8000-000000000001';
const PROP_SCENARIO_ID = '20000000-0000-4000-8000-000000000002';
const BASE_SIM_ID = '30000000-0000-4000-8000-000000000001';
const PROP_SIM_ID = '30000000-0000-4000-8000-000000000002';
const ROAD_TARGET_ID = '40000000-0000-4000-8000-000000000001';
const ROAD_SPILLOVER_ID = '40000000-0000-4000-8000-000000000002';
const ROAD_STABLE_ID = '40000000-0000-4000-8000-000000000003';
const ROAD_BASE_ONLY_ID = '40000000-0000-4000-8000-000000000004';
const ROAD_PROP_ONLY_ID = '40000000-0000-4000-8000-000000000005';
const JUNCTION_1_ID = '50000000-0000-4000-8000-000000000001';
const JUNCTION_2_ID = '50000000-0000-4000-8000-000000000002';
const JUNCTION_UNLINKED_ID = '50000000-0000-4000-8000-000000000003';
const ASSESSMENT_ID = '60000000-0000-4000-8000-000000000001';
const REPORT_ID = '70000000-0000-4000-8000-000000000001';

const SAMPLE_COMP = {
  twoWheelerPct: 48,
  carPct: 29,
  autoRickshawPct: 13,
  busPct: 7,
  truckPct: 3,
  cyclistPph: 90,
  pedestrianPph: 2200,
};

function makeRoad(id: string, name: string, locality: string, lengthMeters: number, lanes = 6): Road {
  return {
    id,
    cityId: CITY_ID,
    osmWayId: `way/${id.slice(-4)}`,
    name,
    locality,
    roadType: 'arterial',
    lanes,
    carriagewayWidthM: lanes * 3.5,
    footpathWidthM: 2.0,
    speedLimitKmh: 50,
    lengthMeters,
    geometry: {
      type: 'LineString',
      coordinates: [
        [78.37, 17.44],
        [78.39, 17.45],
      ],
    },
    baseVolumeVph: 3600,
    baseSpeedKmh: 22,
    baseCongestionScore: 0.78,
    baseComposition: SAMPLE_COMP,
    hasBusRoute: true,
    hasMetroAlignment: false,
    busRidershipDaily: 42000,
    oneWay: false,
    createdAt: '2026-12-12T00:00:00.000Z',
    updatedAt: '2026-12-12T00:00:00.000Z',
  };
}

function makeFlow(
  roadId: string,
  overrides: Partial<TrafficFlow>
): TrafficFlow {
  return {
    roadId,
    timeOfDayMinutes: 570,
    volumeVph: 3400,
    pcuPerHour: 2900,
    capacityPcuPerHour: 3800,
    avgSpeedKmh: 24,
    twoWheelerSpeedKmh: 27,
    busSpeedKmh: 19,
    congestionScore: 0.76,
    congestionLevel: 'high',
    levelOfService: 'D',
    composition: SAMPLE_COMP,
    volumeDeltaPct: 0,
    speedDeltaPct: 0,
    ...overrides,
  };
}

function makeIntersection(
  id: string,
  name: string,
  connectedRoadIds: string[],
  avgDelaySec: number
): Intersection {
  return {
    id,
    cityId: CITY_ID,
    osmNodeId: `node/${id.slice(-4)}`,
    name,
    locality: 'Madhapur',
    junctionType: 'signalized',
    geometry: { type: 'Point', coordinates: [78.382, 17.445] },
    connectedRoadIds,
    hasTrafficSignal: true,
    signalTiming: {
      cycleLengthSec: 120,
      greenPhaseSec: 45,
      amberSec: 4,
      allRedSec: 3,
      pedestrianPhaseSec: 18,
      busPriorityEnabled: false,
    },
    avgDelaySec,
    queueLengthMeters: 160,
    pedestrianVolumePph: 2100,
    hasPedestrianCrossing: true,
    createdAt: '2026-12-12T00:00:00.000Z',
    updatedAt: '2026-12-12T00:00:00.000Z',
  };
}

function makeSampleContext(): AssessmentComputationContext {
  const roads: Road[] = [
    makeRoad(ROAD_TARGET_ID, 'HITEC City Main Road', 'HITEC City', 2200, 6),
    makeRoad(ROAD_SPILLOVER_ID, 'Madhapur Parallel Link', 'Madhapur', 1600, 4),
    makeRoad(ROAD_STABLE_ID, 'Gachibowli Outer Feeder', 'Gachibowli', 1800, 4),
  ];

  const intersections: Intersection[] = [
    makeIntersection(JUNCTION_1_ID, 'Cyber Towers Junction', [ROAD_TARGET_ID], 62),
    makeIntersection(JUNCTION_2_ID, 'Madhapur Petrol Pump Junction', [ROAD_SPILLOVER_ID], 54),
    makeIntersection(JUNCTION_UNLINKED_ID, 'Unlinked Outer Junction', [], 40),
  ];

  const interventions: Intervention[] = [
    {
      id: '80000000-0000-4000-8000-000000000001',
      scenarioId: PROP_SCENARIO_ID,
      targetType: 'road',
      roadId: ROAD_TARGET_ID,
      intersectionId: null,
      targetName: 'HITEC City Main Road',
      type: 'bus_lane',
      label: 'Dedicated Curbside Bus Lane',
      summary: '1-lane dedicated bus lane on HITEC City Main Road',
      enabled: true,
      estimatedCostInrLakhs: 0,
      config: {
        roadId: ROAD_TARGET_ID,
        direction: 'inbound',
        lanesAffected: 1,
        laneAllocation: 'median',
        enabled: true,
      },
      createdById: null,
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
    },
    {
      id: '80000000-0000-4000-8000-000000000002',
      scenarioId: PROP_SCENARIO_ID,
      targetType: 'intersection',
      roadId: null,
      intersectionId: JUNCTION_1_ID,
      targetName: 'Cyber Towers Junction',
      type: 'signal_timing',
      label: 'Cyber Towers TSP Retiming',
      summary: '4-phase retiming with Transit Signal Priority',
      enabled: true,
      estimatedCostInrLakhs: 0,
      config: {
        intersectionId: JUNCTION_1_ID,
        phases: [
          { phaseName: 'NS', approachIds: ['a1'], greenDurationSec: 40, yellowDurationSec: 4, redDurationSec: 76 },
          { phaseName: 'EW', approachIds: ['a2'], greenDurationSec: 36, yellowDurationSec: 4, redDurationSec: 80 },
          { phaseName: 'RT', approachIds: ['a3'], greenDurationSec: 20, yellowDurationSec: 4, redDurationSec: 96 },
          { phaseName: 'PED', approachIds: ['a4'], greenDurationSec: 16, yellowDurationSec: 3, redDurationSec: 101 },
        ],
        greenDurationSec: 40,
        yellowDurationSec: 4,
        redDurationSec: 76,
        transitSignalPriority: true,
      },
      createdById: null,
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
    },
  ];

  const baseMetrics: TrafficMetrics = {
    avgTravelTimeMin: 18.4,
    avgVehicleSpeedKmh: 21.5,
    twoWheelerAvgSpeedKmh: 24.1,
    totalThroughputVph: 9800,
    totalThroughputPcuHr: 8450,
    congestionIndex: 74,
    publicTransportTravelTimeMin: 26.8,
    pedestrianSafetyScore: 62,
    avgIntersectionDelaySec: 58,
    congestedRoadKm: 4.6,
    co2EmissionsKgPerHr: 1183,
  };

  const propMetrics: TrafficMetrics = {
    avgTravelTimeMin: 17.6,
    avgVehicleSpeedKmh: 22.8,
    twoWheelerAvgSpeedKmh: 25.5,
    totalThroughputVph: 9700,
    totalThroughputPcuHr: 8380,
    congestionIndex: 70,
    publicTransportTravelTimeMin: 20.4,
    pedestrianSafetyScore: 66,
    avgIntersectionDelaySec: 54,
    congestedRoadKm: 4.1,
    co2EmissionsKgPerHr: 1173,
  };

  const baselineResult: SimulationResult = {
    id: '90000000-0000-4000-8000-000000000001',
    simulationId: BASE_SIM_ID,
    scenarioId: BASE_SCENARIO_ID,
    timeOfDayMinutes: 570,
    roadFlows: {
      [ROAD_TARGET_ID]: makeFlow(ROAD_TARGET_ID, {
        volumeVph: 4200,
        pcuPerHour: 3600,
        avgSpeedKmh: 18.0,
        congestionScore: 0.88,
        levelOfService: 'E',
      }),
      [ROAD_SPILLOVER_ID]: makeFlow(ROAD_SPILLOVER_ID, {
        volumeVph: 2600,
        pcuPerHour: 2200,
        avgSpeedKmh: 26.0,
        congestionScore: 0.62,
        levelOfService: 'C',
      }),
      [ROAD_STABLE_ID]: makeFlow(ROAD_STABLE_ID, {
        volumeVph: 3000,
        pcuPerHour: 2650,
        avgSpeedKmh: 28.0,
        congestionScore: 0.55,
        levelOfService: 'C',
      }),
      [ROAD_BASE_ONLY_ID]: makeFlow(ROAD_BASE_ONLY_ID, {
        volumeVph: 900,
        pcuPerHour: 760,
        avgSpeedKmh: 32.0,
        congestionScore: 0.35,
        levelOfService: 'B',
      }),
    },
    aggregateMetrics: baseMetrics,
    hourlySeries: [],
    createdAt: '2026-12-12T00:00:00.000Z',
  };

  const proposedResult: SimulationResult = {
    id: '90000000-0000-4000-8000-000000000002',
    simulationId: PROP_SIM_ID,
    scenarioId: PROP_SCENARIO_ID,
    timeOfDayMinutes: 570,
    roadFlows: {
      [ROAD_TARGET_ID]: makeFlow(ROAD_TARGET_ID, {
        volumeVph: 3500,
        pcuPerHour: 3000,
        avgSpeedKmh: 24.5,
        congestionScore: 0.68,
        levelOfService: 'C',
      }),
      [ROAD_SPILLOVER_ID]: makeFlow(ROAD_SPILLOVER_ID, {
        volumeVph: 3250,
        pcuPerHour: 2780,
        avgSpeedKmh: 17.5,
        congestionScore: 0.89,
        levelOfService: 'E',
      }),
      [ROAD_STABLE_ID]: makeFlow(ROAD_STABLE_ID, {
        volumeVph: 3010,
        pcuPerHour: 2660,
        avgSpeedKmh: 27.9,
        congestionScore: 0.55,
        levelOfService: 'C',
      }),
      [ROAD_PROP_ONLY_ID]: makeFlow(ROAD_PROP_ONLY_ID, {
        volumeVph: 700,
        pcuPerHour: 600,
        avgSpeedKmh: 30.0,
        congestionScore: 0.32,
        levelOfService: 'A',
      }),
    },
    aggregateMetrics: propMetrics,
    hourlySeries: [],
    createdAt: '2026-12-12T00:01:00.000Z',
  };

  return {
    project: {
      id: PROJECT_ID,
      code: 'HYD-HITEC-01',
      name: 'Hyderabad HITEC City Bus Priority Corridor',
      description: 'Dedicated bus lane and Cyber Towers TSP evaluation',
      cityId: CITY_ID,
      cityName: 'Hyderabad',
      cityState: 'Telangana',
      locality: 'Madhapur',
      studyArea: 'HITEC City - Madhapur - Gachibowli',
      authority: 'GHMC / HMDA / Hyderabad Traffic Police',
    },
    baselineScenario: {
      id: BASE_SCENARIO_ID,
      projectId: PROJECT_ID,
      name: 'Baseline Network (2026)',
      description: 'Existing road geometry and signal plans',
      isBaseline: true,
      status: 'simulated',
      version: 1,
    },
    proposedScenario: {
      id: PROP_SCENARIO_ID,
      projectId: PROJECT_ID,
      name: 'Option A: Dedicated Bus Lane + Cyber Towers TSP',
      description: 'Proposed transit priority package',
      isBaseline: false,
      status: 'simulated',
      version: 2,
    },
    baselineSimulation: {
      id: BASE_SIM_ID,
      projectId: PROJECT_ID,
      scenarioId: BASE_SCENARIO_ID,
      engineVersion: 'gridlock-bpr-v0.1',
      status: 'completed',
      timeOfDayMinutes: 570,
      inputConfig: null,
      completedAt: '2026-12-12T00:00:00.000Z',
    },
    proposedSimulation: {
      id: PROP_SIM_ID,
      projectId: PROJECT_ID,
      scenarioId: PROP_SCENARIO_ID,
      engineVersion: 'gridlock-bpr-v0.1',
      status: 'completed',
      timeOfDayMinutes: 570,
      inputConfig: null,
      completedAt: '2026-12-12T00:01:00.000Z',
    },
    baselineResult,
    proposedResult,
    roads,
    intersections,
    interventions,
  };
}

describe('Reporting Calculators & Metric Comparisons', () => {
  it('computes absolute and percentage changes with proper directionality', () => {
    const tt = buildMetricComparison({
      key: 'avgTravelTimeMin',
      label: 'Average Travel Time',
      unit: 'min',
      direction: 'lower_is_better',
      baselineValue: 20,
      proposedValue: 16,
    });
    expect(tt.absoluteChange).toBe(-4);
    expect(tt.percentageChange).toBe(-20);
    expect(tt.interpretation).toBe('improvement');

    const speed = buildMetricComparison({
      key: 'avgVehicleSpeedKmh',
      label: 'Average Speed',
      unit: 'km/h',
      direction: 'higher_is_better',
      baselineValue: 20,
      proposedValue: 24,
    });
    expect(speed.absoluteChange).toBe(4);
    expect(speed.percentageChange).toBe(20);
    expect(speed.interpretation).toBe('improvement');

    const delay = buildMetricComparison({
      key: 'avgIntersectionDelaySec',
      label: 'Junction Delay',
      unit: 'sec',
      direction: 'lower_is_better',
      baselineValue: 50,
      proposedValue: 62,
    });
    expect(delay.absoluteChange).toBe(12);
    expect(delay.percentageChange).toBe(24);
    expect(delay.interpretation).toBe('deterioration');

    const throughputDrop = buildMetricComparison({
      key: 'totalThroughputVph',
      label: 'Throughput',
      unit: 'veh/hr',
      direction: 'higher_is_better',
      baselineValue: 10000,
      proposedValue: 8800,
    });
    expect(throughputDrop.interpretation).toBe('deterioration');
  });

  it('handles zero denominators, null, and NaN metrics safely without Infinity or NaN', () => {
    expect(computePercentageChange(0, 15)).toBeNull();
    expect(computePercentageChange(null, 15)).toBeNull();
    expect(computePercentageChange(20, Number.NaN)).toBeNull();
    expect(computeAbsoluteChange(null, 10)).toBeNull();
    expect(computeRoadTravelTimeMin(2000, 0)).toBeNull();
    expect(computeRoadTravelTimeMin(2000, 25, true)).toBeNull();
    expect(computeRoadTravelTimeMin(2000, 30, false)).toBe(4);

    const zeroBase = buildMetricComparison({
      key: 'congestedRoadKm',
      label: 'Congested Road Km',
      unit: 'km',
      direction: 'lower_is_better',
      baselineValue: 0,
      proposedValue: 1.5,
    });
    expect(zeroBase.absoluteChange).toBe(1.5);
    expect(zeroBase.percentageChange).toBeNull();
    expect(zeroBase.interpretation).toBe('deterioration');

    const missing = buildMetricComparison({
      key: 'missing',
      label: 'Missing Metric',
      unit: 'min',
      direction: 'lower_is_better',
      baselineValue: null,
      proposedValue: 12,
    });
    expect(missing.interpretation).toBe('unavailable');
    expect(missing.absoluteChange).toBeNull();
  });
});

describe('RoadImpact, JunctionImpact, NetworkImpact & Compatibility Validation', () => {
  it('detects improved target road, spillover deterioration, negligible road, and retains unmatched roads explicitly', () => {
    const ctx = makeSampleContext();
    const roadsById = new Map(ctx.roads.map((r) => [r.id, r]));
    const roadImpacts = computeRoadImpacts({
      baselineFlows: ctx.baselineResult.roadFlows,
      proposedFlows: ctx.proposedResult.roadFlows,
      roadsById,
      interventions: ctx.interventions,
    });

    expect(roadImpacts.length).toBe(5);

    const target = roadImpacts.find((r) => r.roadId === ROAD_TARGET_ID)!;
    expect(target.isInterventionTarget).toBe(true);
    expect(target.classification).toBe('improved');
    expect(target.impactType).toBe('positive');
    expect(target.baselineTravelTimeMin).toBeGreaterThan(target.proposedTravelTimeMin!);

    const spillover = roadImpacts.find((r) => r.roadId === ROAD_SPILLOVER_ID)!;
    expect(spillover.isInterventionTarget).toBe(false);
    expect(spillover.classification).toBe('deteriorated');
    expect(spillover.redistributionFlag).toBe(true);
    expect(spillover.unintendedCongestionFlag).toBe(true);

    const stable = roadImpacts.find((r) => r.roadId === ROAD_STABLE_ID)!;
    expect(stable.classification).toBe('negligible');

    const baseOnly = roadImpacts.find((r) => r.roadId === ROAD_BASE_ONLY_ID)!;
    expect(baseOnly.presenceStatus).toBe('baseline_only');
    expect(baseOnly.classification).toBe('unmatched');
    expect(baseOnly.modifiedVolume).toBeNull();

    const propOnly = roadImpacts.find((r) => r.roadId === ROAD_PROP_ONLY_ID)!;
    expect(propOnly.presenceStatus).toBe('proposed_only');
    expect(propOnly.classification).toBe('unmatched');
    expect(propOnly.baselineVolume).toBeNull();
  });

  it('evaluates junctions without fabricating queue lengths or spillback metrics', () => {
    const ctx = makeSampleContext();
    const junctionImpacts = computeJunctionImpacts({
      intersections: ctx.intersections,
      baselineFlows: ctx.baselineResult.roadFlows,
      proposedFlows: ctx.proposedResult.roadFlows,
      interventions: ctx.interventions,
    });

    expect(junctionImpacts.length).toBe(3);

    const j1 = junctionImpacts.find((j) => j.intersectionId === JUNCTION_1_ID)!;
    expect(j1.dataSource).toBe('approach_flow_derived');
    expect(j1.classification).toBe('improved');
    expect(j1.queueMetricAvailable).toBe(false);
    expect(j1.spillbackAvailable).toBe(false);
    expect(j1.baselineQueueMeters).toBeNull();
    expect(j1.modifiedQueueMeters).toBeNull();

    const j2 = junctionImpacts.find((j) => j.intersectionId === JUNCTION_2_ID)!;
    expect(j2.classification).toBe('deteriorated');
    expect(j2.bottleneckStatus).toBe('new_bottleneck');

    const j3 = junctionImpacts.find((j) => j.intersectionId === JUNCTION_UNLINKED_ID)!;
    expect(j3.dataSource).toBe('unavailable');
    expect(j3.modifiedDelaySec).toBeNull();
  });

  it('produces mixed network assessment when target improves but surrounding corridor suffers spillover', () => {
    const ctx = makeSampleContext();
    const computed = computeImpactAssessmentFromContext(ctx);

    expect(computed.networkImpact.overallOutcome).toBe('mixed');
    expect(computed.networkImpact.trafficDisplacedToNeighbouringRoads).toBe(true);
    expect(computed.networkImpact.hasSignificantTradeOffs).toBe(true);
    expect(computed.networkImpact.counts.roadsImproved).toBe(1);
    expect(computed.networkImpact.counts.roadsDeteriorated).toBe(1);
    expect(computed.networkImpact.counts.roadsUnmatched).toBe(2);
    expect(computed.spilloverRisks.some((s) => s.includes('Madhapur Parallel Link'))).toBe(true);
    expect(computed.dataLimitations.some((d) => d.toLowerCase().includes('queue'))).toBe(true);
  });

  it('rejects incompatible simulation runs (mismatched project, time-of-day, or non-completed status)', () => {
    const ctx1 = makeSampleContext();
    ctx1.proposedSimulation.projectId = '99999999-9999-4999-8999-999999999999';
    expect(() => validateSimulationCompatibility(ctx1)).toThrow(/project/i);

    const ctx2 = makeSampleContext();
    ctx2.proposedSimulation.timeOfDayMinutes = 1080;
    expect(() => validateSimulationCompatibility(ctx2)).toThrow(/time-of-day/i);

    const ctx3 = makeSampleContext();
    ctx3.baselineSimulation.status = 'running';
    expect(() => validateSimulationCompatibility(ctx3)).toThrow(/not completed/i);

    const ctx4 = makeSampleContext();
    ctx4.baselineScenario.isBaseline = false;
    expect(() => validateSimulationCompatibility(ctx4)).toThrow(/baseline/i);
  });
});

describe('CAPEX Estimator (INR)', () => {
  it('computes itemized low/expected/high CAPEX and annual OPEX for all 4 core intervention types', () => {
    const roadA = makeRoad(ROAD_TARGET_ID, 'HITEC City Main Road', 'HITEC City', 2500, 6);
    const roadB = makeRoad(ROAD_SPILLOVER_ID, 'Madhapur Link', 'Madhapur', 1200, 4);
    const roadsById = new Map<string, Road>([
      [roadA.id, roadA],
      [roadB.id, roadB],
    ]);
    const intersectionsById = new Map<string, Intersection>([
      [JUNCTION_1_ID, makeIntersection(JUNCTION_1_ID, 'Cyber Towers', [roadA.id], 60)],
    ]);

    const interventions: Intervention[] = [
      {
        id: 'i1',
        scenarioId: PROP_SCENARIO_ID,
        targetType: 'road',
        roadId: roadA.id,
        intersectionId: null,
        targetName: roadA.name,
        type: 'bus_lane',
        label: 'Bus Lane',
        summary: '',
        enabled: true,
        estimatedCostInrLakhs: 0,
        config: {
          roadId: roadA.id,
          direction: 'inbound',
          lanesAffected: 1,
          laneAllocation: 'median',
          enabled: true,
        },
        createdById: null,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'i2',
        scenarioId: PROP_SCENARIO_ID,
        targetType: 'road',
        roadId: roadB.id,
        intersectionId: null,
        targetName: roadB.name,
        type: 'road_closure',
        label: 'Pedestrian Closure',
        summary: '',
        enabled: true,
        estimatedCostInrLakhs: 0,
        config: {
          roadId: roadB.id,
          closureStatus: 'pedestrian_only',
        },
        createdById: null,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'i3',
        scenarioId: PROP_SCENARIO_ID,
        targetType: 'road',
        roadId: null, // Intentionally missing road reference -> tests missing road dimensions fallback
        intersectionId: null,
        targetName: 'Unknown Local Street',
        type: 'one_way_conversion',
        label: 'One-Way Conversion',
        summary: '',
        enabled: true,
        estimatedCostInrLakhs: 0,
        config: {
          roadId: 'missing',
          newDirection: 'eastbound',
        },
        createdById: null,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'i4',
        scenarioId: PROP_SCENARIO_ID,
        targetType: 'intersection',
        roadId: null,
        intersectionId: JUNCTION_1_ID,
        targetName: 'Cyber Towers',
        type: 'signal_timing',
        label: 'Signal Timing + TSP',
        summary: '',
        enabled: true,
        estimatedCostInrLakhs: 0,
        config: {
          intersectionId: JUNCTION_1_ID,
          phases: [
            { phaseName: 'P1', approachIds: ['a'], greenDurationSec: 30, yellowDurationSec: 4, redDurationSec: 60 },
            { phaseName: 'P2', approachIds: ['b'], greenDurationSec: 30, yellowDurationSec: 4, redDurationSec: 60 },
            { phaseName: 'P3', approachIds: ['c'], greenDurationSec: 25, yellowDurationSec: 4, redDurationSec: 65 },
          ],
          greenDurationSec: 30,
          yellowDurationSec: 4,
          redDurationSec: 60,
          transitSignalPriority: true,
        },
        createdById: null,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const estimate = calculateCapexEstimate({
      interventions,
      roadsById,
      intersectionsById,
    });

    expect(estimate.currency).toBe('INR');
    expect(estimate.provisional).toBe(true);
    expect(estimate.interventions.length).toBe(4);
    expect(estimate.totalCapexInr.low).toBeLessThan(estimate.totalCapexInr.expected);
    expect(estimate.totalCapexInr.expected).toBeLessThan(estimate.totalCapexInr.high);
    expect(estimate.annualOpexInr.expected).toBeGreaterThan(0);

    // Verify itemized sum matches intervention total
    for (const breakdown of estimate.interventions) {
      const sumExpected = breakdown.items.reduce((s, it) => s + it.expectedInr, 0);
      expect(sumExpected).toBe(breakdown.oneTimeCapexInr.expected);
    }

    // Missing road dimension must be flagged explicitly
    const oneWay = estimate.interventions.find((i) => i.interventionType === 'one_way_conversion')!;
    expect(oneWay.roadLengthMeters).toBeNull();
    expect(oneWay.provisionalReasons.some((r) => r.includes('1.0 km'))).toBe(true);

    // Custom unit cost overrides change total cleanly
    const customSchedule = mergeUnitCostSchedule(DEFAULT_CAPEX_UNIT_COSTS, {
      version: 'custom-ghmc-sor-v1',
      busLane: {
        ...DEFAULT_CAPEX_UNIT_COSTS.busLane,
        laneSeparatorPerKmInr: 9_000_000,
      },
    });
    const customEstimate = calculateCapexEstimate({
      interventions: [interventions[0]!],
      roadsById,
      intersectionsById,
      schedule: customSchedule,
    });
    expect(customEstimate.assumptionVersion).toBe('custom-ghmc-sor-v1');
    expect(customEstimate.totalCapexInr.expected).toBeGreaterThan(
      estimate.interventions[0]!.oneTimeCapexInr.expected
    );
  });

  it('formats INR amounts using Indian numbering commas, Lakh, and Crore', () => {
    expect(formatInrDisplay(14_200_000)).toBe('₹1.42 Cr (₹1,42,00,000)');
    expect(formatInrDisplay(1_450_000)).toBe('₹14.50 Lakh (₹14,50,000)');
    expect(formatInrDisplay(85_000)).toBe('₹85,000');
    expect(formatInrDisplay(14_200_000, true)).toBe('INR 1.42 Cr (INR 1,42,00,000)');
  });
});

describe('PDF & JSON Report Exporters and HTTP Reporting API', () => {
  let app: FastifyInstance;

  const sampleCtx = makeSampleContext();
  const computed = computeImpactAssessmentFromContext(sampleCtx);
  const sampleAssessment = {
    id: ASSESSMENT_ID,
    projectId: PROJECT_ID,
    simulationId: PROP_SIM_ID,
    scenarioId: PROP_SCENARIO_ID,
    baselineScenarioId: BASE_SCENARIO_ID,
    proposedScenarioId: PROP_SCENARIO_ID,
    baselineSimulationId: BASE_SIM_ID,
    proposedSimulationId: PROP_SIM_ID,
    baselineResultId: sampleCtx.baselineResult.id,
    proposedResultId: sampleCtx.proposedResult.id,
    status: 'completed' as const,
    assessmentVersion: 1,
    assessedAt: '2026-12-12T06:00:00.000Z',
    simulationAssumptions: computed.simulationAssumptions,
    baselineMetrics: computed.baselineMetrics,
    modifiedMetrics: computed.modifiedMetrics,
    networkImpact: computed.networkImpact,
    roadImpacts: computed.roadImpacts,
    junctionImpacts: computed.junctionImpacts,
    capexEstimate: computed.capexEstimate,
    summary: computed.summary,
    positiveFindings: computed.positiveFindings,
    spilloverRisks: computed.spilloverRisks,
    recommendedMitigations: computed.recommendedMitigations,
    dataLimitations: computed.dataLimitations,
    estimatedCapexInrCrore: computed.capexEstimate.totalCapexInrCrore.expected,
    createdAt: '2026-12-12T06:00:00.000Z',
    updatedAt: '2026-12-12T06:00:00.000Z',
  };

  beforeAll(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('exports valid JSON and standards-compliant multi-page PDF 1.4 documents', () => {
    const exportCtx: ReportExportContext = {
      project: sampleCtx.project,
      baselineScenario: sampleCtx.baselineScenario,
      proposedScenario: sampleCtx.proposedScenario,
      interventions: sampleCtx.interventions,
      assessment: sampleAssessment,
      reportId: REPORT_ID,
      reportTitle: 'HITEC City Bus Priority — Planning Assessment',
      generatedAtIso: '2026-12-12T06:15:00.000Z',
    };

    const jsonOut = exportAssessmentToJson(exportCtx);
    const parsed = JSON.parse(jsonOut.buffer.toString('utf-8'));
    expect(parsed.schemaVersion).toBe('1.0.0');
    expect(parsed.assessment.id).toBe(ASSESSMENT_ID);
    expect(parsed.disclaimer).toContain('MODELLED ESTIMATE');

    const pdfOut = exportAssessmentToPdf(exportCtx);
    const pdfText = pdfOut.buffer.toString('latin1');
    expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfText.includes('xref')).toBe(true);
    expect(pdfText.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pdfText).toContain('MODELLED ESTIMATE');
    expect(pdfText).toContain(ASSESSMENT_ID);
    expect(pdfText).toContain('Provisional CAPEX');
    expect(pdfText).toContain('Planning Recommendations');
  });

  it('serves assessment generation, retrieval, report generation, and download routes with validation', async () => {
    // Reject invalid UUIDs
    const badId = await app.inject({
      method: 'GET',
      url: '/api/v1/assessments/not-a-uuid',
    });
    expect(badId.statusCode).toBe(400);

    // Reject identical baseline and proposed scenarios
    const sameScenario = await app.inject({
      method: 'POST',
      url: `/api/v1/projects/${PROJECT_ID}/assessments`,
      payload: {
        baselineScenarioId: BASE_SCENARIO_ID,
        proposedScenarioId: BASE_SCENARIO_ID,
        baselineSimulationId: BASE_SIM_ID,
        proposedSimulationId: PROP_SIM_ID,
      },
    });
    expect(sameScenario.statusCode).toBe(400);

    // Mock repository for successful GET /assessments/:id and 404
    vi.spyOn(assessmentRepository, 'findById')
      .mockResolvedValueOnce(sampleAssessment)
      .mockResolvedValueOnce(null);

    const getOk = await app.inject({
      method: 'GET',
      url: `/api/v1/assessments/${ASSESSMENT_ID}`,
    });
    expect(getOk.statusCode).toBe(200);
    expect(getOk.json().data.id).toBe(ASSESSMENT_ID);

    const getMissing = await app.inject({
      method: 'GET',
      url: `/api/v1/assessments/${ASSESSMENT_ID}`,
    });
    expect(getMissing.statusCode).toBe(404);

    // Mock report retrieval & download (PDF regeneration fallback from context)
    const storedPdfReport: StoredReportRecord = {
      id: REPORT_ID,
      projectId: PROJECT_ID,
      assessmentId: ASSESSMENT_ID,
      generatedById: null,
      title: 'HITEC City Bus Priority PDF',
      format: 'pdf',
      status: 'completed',
      reportVersion: 1,
      schemaVersion: '1.0.0',
      mimeType: 'application/pdf',
      fileName: 'gridlock-report-hyd-hitec-01.pdf',
      byteSize: 4096,
      summary: sampleAssessment.networkImpact.narrative,
      storageUrl: `/api/v1/reports/${REPORT_ID}/download`,
      storagePath: null,
      payload: null,
      capexAssumptionVersion: sampleAssessment.capexEstimate.assumptionVersion,
      generatedAt: '2026-12-12T06:15:00.000Z',
      createdAt: '2026-12-12T06:15:00.000Z',
      updatedAt: '2026-12-12T06:15:00.000Z',
    };

    vi.spyOn(reportsRepository, 'findById').mockResolvedValue(storedPdfReport);
    vi.spyOn(reportsRepository, 'loadExportContextForAssessment').mockResolvedValue({
      project: sampleCtx.project,
      baselineScenario: sampleCtx.baselineScenario,
      proposedScenario: sampleCtx.proposedScenario,
      interventions: sampleCtx.interventions,
      assessment: sampleAssessment,
    });

    const metaRes = await app.inject({
      method: 'GET',
      url: `/api/v1/reports/${REPORT_ID}`,
    });
    expect(metaRes.statusCode).toBe(200);
    expect(metaRes.json().data.storageUrl).toBe(`/api/v1/reports/${REPORT_ID}/download`);
    expect(metaRes.json().data.storagePath).toBeUndefined();

    const dlRes = await app.inject({
      method: 'GET',
      url: `/api/v1/reports/${REPORT_ID}/download`,
    });
    expect(dlRes.statusCode).toBe(200);
    expect(dlRes.headers['content-type']).toContain('application/pdf');
    expect(dlRes.headers['content-disposition']).toContain('attachment');
    expect(dlRes.rawPayload.toString('latin1').startsWith('%PDF-1.4')).toBe(true);
  });
});
