import { describe, it, expect } from 'vitest';
import { compositionToPcuPerHour } from './bpr.js';
import { solveUserEquilibrium } from './frankWolfe.js';
import type { SolverLink } from './solver.types.js';

/**
 * 4-node diamond network:
 *   N1 -> N2 -> N4  (Route 1: shorter/faster free-flow, lower capacity)
 *   N1 -> N3 -> N4  (Route 2: longer free-flow, higher capacity)
 */
const FOUR_NODE_LINKS: SolverLink[] = [
  {
    id: 'l12',
    fromNode: 'N1',
    toNode: 'N2',
    lengthMeters: 1000,
    freeFlowSpeedKmh: 60,
    capacityPcuPerHour: 1000,
  },
  {
    id: 'l24',
    fromNode: 'N2',
    toNode: 'N4',
    lengthMeters: 1000,
    freeFlowSpeedKmh: 60,
    capacityPcuPerHour: 1000,
  },
  {
    id: 'l13',
    fromNode: 'N1',
    toNode: 'N3',
    lengthMeters: 1500,
    freeFlowSpeedKmh: 60,
    capacityPcuPerHour: 2500,
  },
  {
    id: 'l34',
    fromNode: 'N3',
    toNode: 'N4',
    lengthMeters: 1500,
    freeFlowSpeedKmh: 60,
    capacityPcuPerHour: 2500,
  },
];

describe('IRC:106 & Frank-Wolfe User-Equilibrium Solver (4-node network)', () => {
  it('converts mixed Indian vehicle composition into PCU/hr using IRC:106 factors', () => {
    const pcu = compositionToPcuPerHour(1000, {
      twoWheelerPct: 40,
      carPct: 25,
      autoRickshawPct: 20,
      busPct: 10,
      truckPct: 5,
      cyclistPph: 100,
      pedestrianPph: 800,
    });

    // 1000 * (0.4*0.5 + 0.25*1.0 + 0.20*1.2 + 0.10*2.2 + 0.05*2.2) + 100*0.4 = 1020 + 40
    expect(pcu).toBeCloseTo(1060, 4);
  });

  it('splits congested demand across parallel 4-node routes to equalize travel times', () => {
    const result = solveUserEquilibrium({
      links: FOUR_NODE_LINKS,
      demands: [{ origin: 'N1', destination: 'N4', pcuPerHour: 2200 }],
      maxIterations: 200,
      convergenceTolerance: 1e-4,
    });

    expect(result.converged).toBe(true);
    expect(result.relativeGap).toBeLessThanOrEqual(1e-4);

    const route1Flow = result.links.l12!.flowPcuPerHour;
    const route2Flow = result.links.l13!.flowPcuPerHour;
    expect(route1Flow).toBeGreaterThan(0);
    expect(route2Flow).toBeGreaterThan(0);
    expect(route1Flow + route2Flow).toBeCloseTo(2200, 1);

    // Flow conservation at intermediate nodes N2 and N3
    expect(result.links.l12!.flowPcuPerHour).toBeCloseTo(result.links.l24!.flowPcuPerHour, 2);
    expect(result.links.l13!.flowPcuPerHour).toBeCloseTo(result.links.l34!.flowPcuPerHour, 2);

    // Wardrop equilibrium: used route travel times equalize
    const route1Time = result.links.l12!.travelTimeMin + result.links.l24!.travelTimeMin;
    const route2Time = result.links.l13!.travelTimeMin + result.links.l34!.travelTimeMin;
    expect(Math.abs(route1Time - route2Time)).toBeLessThan(0.05);
  });

  it('routes low demand on fastest free-flow path and increases delay monotonically with load', () => {
    const lowDemand = solveUserEquilibrium({
      links: FOUR_NODE_LINKS,
      demands: [{ origin: 'N1', destination: 'N4', pcuPerHour: 300 }],
      maxIterations: 100,
      convergenceTolerance: 1e-4,
    });

    const highDemand = solveUserEquilibrium({
      links: FOUR_NODE_LINKS,
      demands: [{ origin: 'N1', destination: 'N4', pcuPerHour: 2200 }],
      maxIterations: 100,
      convergenceTolerance: 1e-4,
    });

    expect(lowDemand.links.l12!.flowPcuPerHour).toBeCloseTo(300, 2);
    expect(lowDemand.links.l13!.flowPcuPerHour).toBeCloseTo(0, 2);
    expect(lowDemand.links.l12!.vcRatio).toBeCloseTo(0.3, 3);
    expect(highDemand.avgTravelTimeMin).toBeGreaterThan(lowDemand.avgTravelTimeMin);
    expect(highDemand.totalDelayPcuMin).toBeGreaterThan(lowDemand.totalDelayPcuMin);
  });
});
