import type {
  CapexCostLineItem,
  CapexEstimate,
  Intervention,
  InterventionCapexBreakdown,
} from '../../../types/simulation.js';
import type {
  CapexCalculationInput,
  CapexUnitCostSchedule,
} from '../types/reporting.types.js';
import { roundTo } from '../calculators/percentage-change.calculator.js';

/**
 * Provisional Indian urban roadworks unit-cost schedule (INR).
 * Explicitly marked provisional — intended for planning-stage order-of-magnitude
 * comparison prior to detailed engineering DPR and state PWD/GHMC/BBMP Schedule of Rates (SoR) costing.
 */
export const DEFAULT_CAPEX_UNIT_COSTS: CapexUnitCostSchedule = {
  version: 'gridlock-inr-provisional-v1.0',
  description:
    'Provisional planning-stage INR unit cost assumptions for Indian urban mobility interventions (indicative order-of-magnitude benchmarks; not a verified contractor tender or state SoR quote).',
  lowMultiplier: 0.8,
  highMultiplier: 1.3,
  annualOpexPctOfCapex: 0.08,
  busLane: {
    thermoplasticMarkingPerKmInr: 1_200_000, // INR 12 lakh / km
    signageAndGantryPerKmInr: 1_800_000, // INR 18 lakh / km
    laneSeparatorPerKmInr: 4_500_000, // INR 45 lakh / km (bollard/kerb segregation)
    junctionModificationPerKmInr: 2_500_000, // INR 25 lakh / km prorated
    civilRehabilitationPerKmInr: 6_000_000, // INR 60 lakh / km (bus bay & pavement strengthening)
  },
  roadClosure: {
    signageSetInr: 450_000, // INR 4.5 lakh per closure corridor
    removableBarriersPerUnitInr: 35_000, // INR 35k per bollard/barrier unit
    defaultBarrierCount: 16,
    accessModificationLumpSumInr: 1_200_000, // INR 12 lakh (emergency & delivery access)
    trafficManagementPlanInr: 600_000, // INR 6 lakh diversion signage & marshalling setup
  },
  oneWayConversion: {
    regulatorySignagePerKmInr: 900_000, // INR 9 lakh / km
    laneMarkingPerKmInr: 850_000, // INR 8.5 lakh / km
    junctionChannelizationPerKmInr: 2_000_000, // INR 20 lakh / km
    trafficManagementLumpSumInr: 750_000, // INR 7.5 lakh diversion & publicity
  },
  signalTiming: {
    controllerUpgradeInr: 1_400_000, // INR 14 lakh (ATCS-ready traffic signal controller)
    signalHeadHardwareInr: 650_000, // INR 6.5 lakh (LED aspects, pedestrian countdowns)
    tspTransponderHardwareInr: 950_000, // INR 9.5 lakh (bus priority receiver/detector)
    installationAndConfigInr: 350_000, // INR 3.5 lakh
    testingAndCommissioningInr: 200_000, // INR 2 lakh
  },
  genericFallback: {
    perKmRoadWorkInr: 5_000_000, // INR 50 lakh / km provisional placeholder
    perJunctionWorkInr: 2_500_000, // INR 25 lakh / junction provisional placeholder
  },
};

export function formatInrNumber(amountInr: number): string {
  const rounded = Math.round(amountInr);
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded).toString();
  if (abs.length <= 3) return `${sign}${abs}`;
  const last3 = abs.slice(-3);
  const rest = abs.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${sign}${rest},${last3}`;
}

export function formatInrDisplay(amountInr: number, asciiSafe = false): string {
  const prefix = asciiSafe ? 'INR ' : '₹';
  if (Math.abs(amountInr) >= 10_000_000) {
    const crore = roundTo(amountInr / 10_000_000, 2);
    return `${prefix}${crore.toFixed(2)} Cr (${prefix}${formatInrNumber(amountInr)})`;
  }
  if (Math.abs(amountInr) >= 100_000) {
    const lakh = roundTo(amountInr / 100_000, 2);
    return `${prefix}${lakh.toFixed(2)} Lakh (${prefix}${formatInrNumber(amountInr)})`;
  }
  return `${prefix}${formatInrNumber(amountInr)}`;
}

export function mergeUnitCostSchedule(
  base: CapexUnitCostSchedule,
  overrides?: Partial<CapexUnitCostSchedule>
): CapexUnitCostSchedule {
  if (!overrides) return base;
  return {
    ...base,
    ...overrides,
    busLane: { ...base.busLane, ...(overrides.busLane ?? {}) },
    roadClosure: { ...base.roadClosure, ...(overrides.roadClosure ?? {}) },
    oneWayConversion: {
      ...base.oneWayConversion,
      ...(overrides.oneWayConversion ?? {}),
    },
    signalTiming: { ...base.signalTiming, ...(overrides.signalTiming ?? {}) },
    genericFallback: {
      ...base.genericFallback,
      ...(overrides.genericFallback ?? {}),
    },
  };
}

function makeLineItem(
  component: string,
  unit: string,
  quantity: number,
  unitCostInr: number,
  assumptionBasis: string,
  schedule: CapexUnitCostSchedule,
  provisional: boolean
): CapexCostLineItem {
  const expectedInr = Math.round(quantity * unitCostInr);
  return {
    component,
    unit,
    quantity: roundTo(quantity, 3),
    unitCostInr: Math.round(unitCostInr),
    lowInr: Math.round(expectedInr * schedule.lowMultiplier),
    expectedInr,
    highInr: Math.round(expectedInr * schedule.highMultiplier),
    assumptionBasis,
    provisional,
  };
}

function getConfigObject(intervention: Intervention): Record<string, unknown> {
  const raw = intervention.config as Record<string, unknown> | undefined;
  if (!raw) return {};
  if (raw.params && typeof raw.params === 'object' && raw.params !== null) {
    return raw.params as Record<string, unknown>;
  }
  return raw;
}

function estimateSingleIntervention(
  intervention: Intervention,
  schedule: CapexUnitCostSchedule,
  roadLengthMeters: number | null,
  roadLanes: number | null
): InterventionCapexBreakdown {
  const cfg = getConfigObject(intervention);
  const provisionalReasons: string[] = [
    `Uses provisional indicative unit rates (${schedule.version}); replace with local municipal SoR rates during DPR preparation.`,
  ];

  const hasRoadLength = typeof roadLengthMeters === 'number' && roadLengthMeters > 0;
  const effectiveLengthKm = hasRoadLength ? roadLengthMeters / 1000 : 1.0;

  if (intervention.targetType === 'road' && !hasRoadLength) {
    provisionalReasons.push(
      'Road length unavailable in network data; defaulted to 1.0 km provisional corridor length.'
    );
  }

  const lanesAffected =
    typeof cfg.lanesAffected === 'number'
      ? cfg.lanesAffected
      : typeof cfg.lanesConverted === 'number'
        ? cfg.lanesConverted
        : roadLanes !== null
          ? Math.min(1, roadLanes)
          : null;

  const items: CapexCostLineItem[] = [];

  switch (intervention.type) {
    case 'bus_lane': {
      const laneFactor = Math.max(1, lanesAffected ?? 1);
      const allocation = String(cfg.laneAllocation ?? 'curbside');
      const needsCivil = allocation === 'median' || allocation === 'dedicated_24h';

      items.push(
        makeLineItem(
          'Thermoplastic bus lane road marking & colour surfacing',
          'lane-km',
          effectiveLengthKm * laneFactor,
          schedule.busLane.thermoplasticMarkingPerKmInr,
          'Scaled by corridor length and affected lane count',
          schedule,
          true
        ),
        makeLineItem(
          'Overhead signage, lane gantries & bus-only regulatory boards',
          'corridor-km',
          effectiveLengthKm,
          schedule.busLane.signageAndGantryPerKmInr,
          'IRC:67 urban arterial signage density assumption',
          schedule,
          true
        ),
        makeLineItem(
          'Physical lane separators / mountable kerbs & delineators',
          'corridor-km',
          effectiveLengthKm,
          schedule.busLane.laneSeparatorPerKmInr,
          `Lane allocation mode: ${allocation}`,
          schedule,
          true
        ),
        makeLineItem(
          'Junction approach taper & turning-conflict modifications',
          'corridor-km',
          effectiveLengthKm,
          schedule.busLane.junctionModificationPerKmInr,
          'Prorated per km of dedicated bus corridor',
          schedule,
          true
        )
      );

      if (needsCivil) {
        items.push(
          makeLineItem(
            'Civil works (pavement strengthening & bus bay realignment)',
            'corridor-km',
            effectiveLengthKm,
            schedule.busLane.civilRehabilitationPerKmInr,
            `Included for ${allocation} dedicated bus lane treatment`,
            schedule,
            true
          )
        );
      }
      break;
    }

    case 'road_closure': {
      const closureStatus = String(cfg.closureStatus ?? 'full_closure');
      const barrierCount =
        closureStatus === 'partial_closure'
          ? Math.round(schedule.roadClosure.defaultBarrierCount * 0.6)
          : schedule.roadClosure.defaultBarrierCount;

      items.push(
        makeLineItem(
          'Regulatory closure & advance diversion signage package',
          'corridor',
          1,
          schedule.roadClosure.signageSetInr,
          `Closure mode: ${closureStatus}`,
          schedule,
          true
        ),
        makeLineItem(
          'Removable bollards / modular traffic barriers',
          'unit',
          barrierCount,
          schedule.roadClosure.removableBarriersPerUnitInr,
          `${barrierCount} barrier units across entry/exit points`,
          schedule,
          true
        ),
        makeLineItem(
          'Emergency & local property access modifications',
          'lump-sum',
          1,
          schedule.roadClosure.accessModificationLumpSumInr,
          'Kerb drop, emergency vehicle gate & service access adjustment',
          schedule,
          true
        ),
        makeLineItem(
          'Traffic management infrastructure & diversion commissioning',
          'lump-sum',
          1,
          schedule.roadClosure.trafficManagementPlanInr,
          'Temporary diversion signage and traffic police deployment support',
          schedule,
          true
        )
      );
      break;
    }

    case 'one_way_conversion': {
      items.push(
        makeLineItem(
          'One-way regulatory, no-entry & directional signage',
          'corridor-km',
          effectiveLengthKm,
          schedule.oneWayConversion.regulatorySignagePerKmInr,
          'Both corridor ends and intermediate side-street junctions',
          schedule,
          true
        ),
        makeLineItem(
          'Lane arrow & centreline remarking',
          'corridor-km',
          effectiveLengthKm,
          schedule.oneWayConversion.laneMarkingPerKmInr,
          'Thermoplastic re-striping for unidirectional lane allocation',
          schedule,
          true
        ),
        makeLineItem(
          'Junction island & turning channelization modifications',
          'corridor-km',
          effectiveLengthKm,
          schedule.oneWayConversion.junctionChannelizationPerKmInr,
          'Minor geometric modifications at entry/exit junctions',
          schedule,
          true
        ),
        makeLineItem(
          'Traffic management & public notification rollout',
          'lump-sum',
          1,
          schedule.oneWayConversion.trafficManagementLumpSumInr,
          'Initial enforcement signage and stakeholder communication',
          schedule,
          true
        )
      );
      break;
    }

    case 'signal_timing': {
      const phases = Array.isArray(cfg.phases) ? cfg.phases : [];
      const hasTsp = cfg.transitSignalPriority === true;
      const needsControllerUpgrade = phases.length >= 3 || hasTsp;

      if (needsControllerUpgrade) {
        items.push(
          makeLineItem(
            'Adaptive/multi-phase signal controller upgrade',
            'junction',
            1,
            schedule.signalTiming.controllerUpgradeInr,
            `Required for ${phases.length || 'multi'}-phase timing${hasTsp ? ' with TSP' : ''}`,
            schedule,
            true
          )
        );
      }

      if (phases.length >= 4) {
        items.push(
          makeLineItem(
            'Signal head & pedestrian countdown hardware upgrades',
            'junction',
            1,
            schedule.signalTiming.signalHeadHardwareInr,
            'Additional phase aspect hardware for 4+ phase junction control',
            schedule,
            true
          )
        );
      }

      if (hasTsp) {
        items.push(
          makeLineItem(
            'Transit Signal Priority (TSP) bus detection hardware',
            'junction',
            1,
            schedule.signalTiming.tspTransponderHardwareInr,
            'Enabled because transitSignalPriority = true',
            schedule,
            true
          )
        );
      }

      items.push(
        makeLineItem(
          'Signal timing plan configuration & controller programming',
          'junction',
          1,
          schedule.signalTiming.installationAndConfigInr,
          'Engineering programming, phase validation & fail-safe interlocks',
          schedule,
          true
        ),
        makeLineItem(
          'Field testing, fine-tuning & commissioning',
          'junction',
          1,
          schedule.signalTiming.testingAndCommissioningInr,
          'Peak-hour field calibration with traffic police',
          schedule,
          true
        )
      );
      break;
    }

    default: {
      provisionalReasons.push(
        `Intervention type '${intervention.type}' does not have a dedicated itemized cost template; fallback provisional rate applied.`
      );
      const isRoadTarget = intervention.targetType === 'road';
      const userHintInr =
        intervention.estimatedCostInrLakhs > 0
          ? intervention.estimatedCostInrLakhs * 100_000
          : null;

      if (userHintInr !== null) {
        items.push(
          makeLineItem(
            `Provisional intervention allowance (${intervention.type})`,
            'lump-sum',
            1,
            userHintInr,
            'Derived from planner-entered estimatedCostInrLakhs (unverified)',
            schedule,
            true
          )
        );
      } else {
        items.push(
          makeLineItem(
            `Provisional civil & traffic works (${intervention.type})`,
            isRoadTarget ? 'corridor-km' : 'junction',
            isRoadTarget ? effectiveLengthKm : 1,
            isRoadTarget
              ? schedule.genericFallback.perKmRoadWorkInr
              : schedule.genericFallback.perJunctionWorkInr,
            'Generic provisional benchmark pending itemized schedule of rates',
            schedule,
            true
          )
        );
      }
      break;
    }
  }

  const low = items.reduce((s, item) => s + item.lowInr, 0);
  const expected = items.reduce((s, item) => s + item.expectedInr, 0);
  const high = items.reduce((s, item) => s + item.highInr, 0);

  return {
    interventionId: intervention.id,
    interventionType: intervention.type,
    label: intervention.label,
    targetName: intervention.targetName,
    roadLengthMeters,
    lanesAffected,
    provisional: true,
    provisionalReasons,
    items,
    oneTimeCapexInr: { low, expected, high },
    annualOpexInr: {
      low: Math.round(low * schedule.annualOpexPctOfCapex),
      expected: Math.round(expected * schedule.annualOpexPctOfCapex),
      high: Math.round(high * schedule.annualOpexPctOfCapex),
    },
  };
}

/**
 * Computes itemized INR CAPEX (low/expected/high) and recurring annual OPEX
 * for all enabled interventions in a proposed scenario.
 */
export function calculateCapexEstimate(input: CapexCalculationInput): CapexEstimate {
  const schedule = input.schedule ?? DEFAULT_CAPEX_UNIT_COSTS;
  const enabledInterventions = input.interventions.filter((i) => i.enabled);

  const breakdowns = enabledInterventions.map((intervention) => {
    const road = intervention.roadId ? input.roadsById.get(intervention.roadId) : undefined;
    return estimateSingleIntervention(
      intervention,
      schedule,
      road ? road.lengthMeters : null,
      road ? road.lanes : null
    );
  });

  const lowInr = breakdowns.reduce((s, b) => s + b.oneTimeCapexInr.low, 0);
  const expectedInr = breakdowns.reduce((s, b) => s + b.oneTimeCapexInr.expected, 0);
  const highInr = breakdowns.reduce((s, b) => s + b.oneTimeCapexInr.high, 0);

  const opexLow = breakdowns.reduce((s, b) => s + b.annualOpexInr.low, 0);
  const opexExpected = breakdowns.reduce((s, b) => s + b.annualOpexInr.expected, 0);
  const opexHigh = breakdowns.reduce((s, b) => s + b.annualOpexInr.high, 0);

  return {
    currency: 'INR',
    assumptionVersion: schedule.version,
    assumptionDescription: schedule.description,
    provisional: true,
    disclaimer:
      'All CAPEX and annual OPEX figures are provisional planning-stage estimates in INR based on transparent unit-cost assumptions and must not be treated as contractor quotations or approved state Schedule of Rates (SoR) budgets.',
    totalCapexInr: {
      low: lowInr,
      expected: expectedInr,
      high: highInr,
    },
    totalCapexInrCrore: {
      low: roundTo(lowInr / 10_000_000, 3),
      expected: roundTo(expectedInr / 10_000_000, 3),
      high: roundTo(highInr / 10_000_000, 3),
    },
    annualOpexInr: {
      low: opexLow,
      expected: opexExpected,
      high: opexHigh,
    },
    formattedTotals: {
      low: formatInrDisplay(lowInr),
      expected: formatInrDisplay(expectedInr),
      high: formatInrDisplay(highInr),
      annualOpexExpected: formatInrDisplay(opexExpected),
    },
    interventions: breakdowns,
    assumptionsUsed: {
      version: schedule.version,
      lowMultiplier: schedule.lowMultiplier,
      highMultiplier: schedule.highMultiplier,
      annualOpexPctOfCapex: schedule.annualOpexPctOfCapex,
      unitCosts: schedule,
    },
  };
}
