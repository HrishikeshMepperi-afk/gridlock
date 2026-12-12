import { bprIntegral, bprTravelTimeMin, computeFreeFlowTimeMin } from './bpr.js';
import { findShortestPath, type OutgoingEdge } from './dijkstra.js';
import { BPR_DEFAULTS, SOLVER_DEFAULTS } from './irc106.constants.js';
import type {
  OdDemand,
  SolverLink,
  SolverLinkResult,
  SolverNetworkInput,
  SolverOutput,
} from './solver.types.js';

function assignAllOrNothing(
  linkCount: number,
  adjacency: Map<string, OutgoingEdge[]>,
  linkCosts: readonly number[],
  demands: readonly OdDemand[]
): number[] {
  const flows = new Array<number>(linkCount).fill(0);
  const pathCache = new Map<string, number[] | null>();

  for (const od of demands) {
    if (od.pcuPerHour <= 0 || od.origin === od.destination) continue;
    const key = `${od.origin}->${od.destination}`;
    let path = pathCache.get(key);
    if (path === undefined) {
      path = findShortestPath(adjacency, linkCosts, od.origin, od.destination);
      pathCache.set(key, path);
    }
    if (!path) continue;
    for (const linkIdx of path) {
      flows[linkIdx] = (flows[linkIdx] ?? 0) + od.pcuPerHour;
    }
  }
  return flows;
}

function evaluateObjective(
  links: readonly SolverLink[],
  freeFlowTimes: readonly number[],
  flows: readonly number[],
  auxFlows: readonly number[],
  lambda: number
): number {
  let total = 0;
  for (let i = 0; i < links.length; i++) {
    const link = links[i]!;
    const v = flows[i]! + lambda * (auxFlows[i]! - flows[i]!);
    total += bprIntegral(
      freeFlowTimes[i]!,
      v,
      link.capacityPcuPerHour,
      link.bprAlpha ?? BPR_DEFAULTS.alpha,
      link.bprBeta ?? BPR_DEFAULTS.beta,
      link.closed ?? false
    );
  }
  return total;
}

function goldenSectionStepSize(
  links: readonly SolverLink[],
  freeFlowTimes: readonly number[],
  flows: readonly number[],
  auxFlows: readonly number[]
): number {
  const phi = (Math.sqrt(5) - 1) / 2;
  let a = 0;
  let b = 1;
  let c = b - phi * (b - a);
  let d = a + phi * (b - a);
  let fc = evaluateObjective(links, freeFlowTimes, flows, auxFlows, c);
  let fd = evaluateObjective(links, freeFlowTimes, flows, auxFlows, d);

  for (let step = 0; step < SOLVER_DEFAULTS.lineSearchSteps; step++) {
    if (fc < fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - phi * (b - a);
      fc = evaluateObjective(links, freeFlowTimes, flows, auxFlows, c);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + phi * (b - a);
      fd = evaluateObjective(links, freeFlowTimes, flows, auxFlows, d);
    }
  }
  return (a + b) / 2;
}

/**
 * Pure Frank-Wolfe static user-equilibrium assignment with BPR link delay
 * and Dijkstra shortest-path routing. Contains zero DB or I/O dependencies.
 */
export function solveUserEquilibrium(input: SolverNetworkInput): SolverOutput {
  const {
    links,
    demands,
    maxIterations = SOLVER_DEFAULTS.maxIterations,
    convergenceTolerance = SOLVER_DEFAULTS.convergenceTolerance,
  } = input;

  const adjacency = new Map<string, OutgoingEdge[]>();
  const freeFlowTimes = new Array<number>(links.length);

  for (let i = 0; i < links.length; i++) {
    const link = links[i]!;
    freeFlowTimes[i] = computeFreeFlowTimeMin(link.lengthMeters, link.freeFlowSpeedKmh);
    const list = adjacency.get(link.fromNode);
    if (list) list.push({ toNode: link.toNode, linkIndex: i });
    else adjacency.set(link.fromNode, [{ toNode: link.toNode, linkIndex: i }]);
  }

  const initialCosts = links.map((link, i) =>
    bprTravelTimeMin(
      freeFlowTimes[i]!,
      0,
      link.capacityPcuPerHour,
      link.bprAlpha ?? BPR_DEFAULTS.alpha,
      link.bprBeta ?? BPR_DEFAULTS.beta,
      link.closed ?? false
    )
  );

  let flows = assignAllOrNothing(links.length, adjacency, initialCosts, demands);
  let iterations = 0;
  let relativeGap = 0;
  let converged = false;

  for (let iter = 1; iter <= maxIterations; iter++) {
    iterations = iter;
    const currentTimes = links.map((link, i) =>
      bprTravelTimeMin(
        freeFlowTimes[i]!,
        flows[i]!,
        link.capacityPcuPerHour,
        link.bprAlpha ?? BPR_DEFAULTS.alpha,
        link.bprBeta ?? BPR_DEFAULTS.beta,
        link.closed ?? false
      )
    );

    const auxFlows = assignAllOrNothing(links.length, adjacency, currentTimes, demands);

    let numerator = 0;
    let denominator = 0;
    for (let i = 0; i < links.length; i++) {
      const t = currentTimes[i]!;
      numerator += t * (flows[i]! - auxFlows[i]!);
      denominator += t * flows[i]!;
    }

    relativeGap = denominator > 0 ? Math.max(0, numerator / denominator) : 0;
    if (relativeGap <= convergenceTolerance) {
      converged = true;
      break;
    }

    const lambda = goldenSectionStepSize(links, freeFlowTimes, flows, auxFlows);
    const nextFlows = new Array<number>(links.length);
    for (let i = 0; i < links.length; i++) {
      nextFlows[i] = flows[i]! + lambda * (auxFlows[i]! - flows[i]!);
    }
    flows = nextFlows;
  }

  const linkResults: Record<string, SolverLinkResult> = {};
  let totalTravelerMin = 0;
  let totalDelayPcuMin = 0;
  let totalFlowPcuHr = 0;

  for (let i = 0; i < links.length; i++) {
    const link = links[i]!;
    const flow = flows[i]!;
    const t0 = freeFlowTimes[i]!;
    const tt = bprTravelTimeMin(
      t0,
      flow,
      link.capacityPcuPerHour,
      link.bprAlpha ?? BPR_DEFAULTS.alpha,
      link.bprBeta ?? BPR_DEFAULTS.beta,
      link.closed ?? false
    );
    const delayMin = link.closed ? 0 : Math.max(0, tt - t0);
    const vcRatio = link.capacityPcuPerHour > 0 ? flow / link.capacityPcuPerHour : 0;
    const speedKmh = link.closed
      ? 0
      : tt > 0
        ? (link.lengthMeters / 1000) / (tt / 60)
        : link.freeFlowSpeedKmh;

    linkResults[link.id] = {
      linkId: link.id,
      flowPcuPerHour: Number(flow.toFixed(2)),
      capacityPcuPerHour: link.capacityPcuPerHour,
      vcRatio: Number(vcRatio.toFixed(4)),
      freeFlowTimeMin: Number(t0.toFixed(3)),
      travelTimeMin: Number(tt.toFixed(3)),
      delayMin: Number(delayMin.toFixed(3)),
      speedKmh: Number(speedKmh.toFixed(2)),
    };

    totalFlowPcuHr += flow;
    if (!link.closed) {
      totalTravelerMin += flow * tt;
      totalDelayPcuMin += flow * delayMin;
    }
  }

  const totalOdDemand = demands.reduce(
    (sum, d) => (d.origin !== d.destination && d.pcuPerHour > 0 ? sum + d.pcuPerHour : sum),
    0
  );
  const avgTravelTimeMin =
    totalOdDemand > 0
      ? totalTravelerMin / totalOdDemand
      : totalFlowPcuHr > 0
        ? totalTravelerMin / totalFlowPcuHr
        : 0;

  return {
    links: linkResults,
    iterations,
    relativeGap: Number(relativeGap.toFixed(6)),
    converged,
    avgTravelTimeMin: Number(avgTravelTimeMin.toFixed(3)),
    totalDelayPcuMin: Number(totalDelayPcuMin.toFixed(2)),
    totalFlowPcuHr: Number(totalFlowPcuHr.toFixed(2)),
  };
}
