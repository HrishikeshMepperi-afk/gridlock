import type { VehicleComposition } from '../../types/network.js';
import { BPR_DEFAULTS, IRC106_PCU_FACTORS } from './irc106.constants.js';

/**
 * Converts mixed Indian vehicle volume (vehicles/hour) + composition percentages
 * and cyclist flow into equivalent Passenger Car Units per hour (PCU/hr) using IRC:106.
 */
export function compositionToPcuPerHour(
  motorisedVolumeVph: number,
  composition: VehicleComposition
): number {
  const weightedFactor =
    (composition.twoWheelerPct / 100) * IRC106_PCU_FACTORS.two_wheeler +
    (composition.carPct / 100) * IRC106_PCU_FACTORS.car +
    (composition.autoRickshawPct / 100) * IRC106_PCU_FACTORS.auto_rickshaw +
    (composition.busPct / 100) * IRC106_PCU_FACTORS.bus +
    (composition.truckPct / 100) * IRC106_PCU_FACTORS.truck;

  const motorisedPcu = Math.max(0, motorisedVolumeVph) * weightedFactor;
  const cyclistPcu = Math.max(0, composition.cyclistPph) * IRC106_PCU_FACTORS.cyclist;
  return motorisedPcu + cyclistPcu;
}

export function computeFreeFlowTimeMin(
  lengthMeters: number,
  freeFlowSpeedKmh: number
): number {
  const safeLengthKm = Math.max(0.01, lengthMeters / 1000);
  const safeSpeedKmh = Math.max(5, freeFlowSpeedKmh);
  return (safeLengthKm / safeSpeedKmh) * 60;
}

/**
 * BPR link travel time: t(v) = t0 * (1 + alpha * (v / c)^beta).
 */
export function bprTravelTimeMin(
  freeFlowTimeMin: number,
  flowPcu: number,
  capacityPcu: number,
  alpha: number = BPR_DEFAULTS.alpha,
  beta: number = BPR_DEFAULTS.beta,
  closed = false
): number {
  if (closed || capacityPcu <= 0) {
    return BPR_DEFAULTS.closedLinkPenaltyMin;
  }
  const vc = Math.max(0, flowPcu) / capacityPcu;
  return freeFlowTimeMin * (1 + alpha * Math.pow(vc, beta));
}

/**
 * Definite integral of BPR link travel time from 0 to flowPcu, used by Frank-Wolfe
 * Beckmann objective evaluation during line search.
 */
export function bprIntegral(
  freeFlowTimeMin: number,
  flowPcu: number,
  capacityPcu: number,
  alpha: number = BPR_DEFAULTS.alpha,
  beta: number = BPR_DEFAULTS.beta,
  closed = false
): number {
  const v = Math.max(0, flowPcu);
  if (closed || capacityPcu <= 0) {
    return BPR_DEFAULTS.closedLinkPenaltyMin * v;
  }
  const vc = v / capacityPcu;
  return freeFlowTimeMin * v * (1 + (alpha / (beta + 1)) * Math.pow(vc, beta));
}
