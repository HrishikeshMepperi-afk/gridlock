import type { RoadType, VehicleCategory } from '../../types/network.js';

/**
 * Source: IRC:106-1990 (Indian Roads Congress — "Guidelines for Capacity of Urban Roads
 * in Plain Areas", Table 1: Recommended PCU Factors for Various Types of Vehicles on Urban Roads).
 *
 * Where IRC:106 specifies a range depending on compositional share (<= 5% vs > 10%),
 * typical mid-range urban arterial values are used and documented for reproducibility.
 */
export const IRC106_PCU_FACTORS: Record<VehicleCategory, number> = {
  two_wheeler: 0.5,
  car: 1.0,
  auto_rickshaw: 1.2,
  bus: 2.2,
  truck: 2.2,
  cyclist: 0.4,
  pedestrian: 0.0,
};

/**
 * Standard Bureau of Public Roads (BPR) link performance function parameters:
 * t(v) = t0 * (1 + alpha * (v / c)^beta)
 */
export const BPR_DEFAULTS = {
  alpha: 0.15,
  beta: 4.0,
  closedLinkPenaltyMin: 10_000,
} as const;

export const SOLVER_DEFAULTS = {
  maxIterations: 50,
  convergenceTolerance: 1e-4,
  lineSearchSteps: 28,
} as const;

/**
 * Indicative single-lane saturation capacity (PCU/hr/lane) aligned with IRC:106-1990
 * urban road classification.
 */
export const IRC106_LANE_CAPACITY_PCU_HR: Record<RoadType, number> = {
  flyover: 1800,
  ring_road: 1650,
  arterial: 1500,
  boulevard: 1450,
  transit_corridor: 1350,
  collector: 1100,
  local: 850,
};

/**
 * Returns an IST time-of-day demand multiplier capturing Indian morning (09:30)
 * and evening (18:30) peak curves.
 */
export function getIstDemandMultiplier(timeOfDayMinutes: number): number {
  const hour = Math.max(0, Math.min(23.99, timeOfDayMinutes / 60));
  const amPeak = Math.exp(-Math.pow((hour - 9.5) / 1.6, 2));
  const pmPeak = Math.exp(-Math.pow((hour - 18.5) / 1.8, 2));
  const middayBase = hour >= 7 && hour <= 21 ? 0.55 : 0.25;
  return Number((middayBase + 0.52 * amPeak + 0.58 * pmPeak).toFixed(3));
}
