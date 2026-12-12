import type { Road, TrafficFlow } from '../../../types/network.js';
import { isFiniteNumber, roundTo } from './percentage-change.calculator.js';

/**
 * Derives link travel time in minutes from road length (m) and average speed (km/h).
 * Returns null if the road is closed, speed <= 0, or dimensions are unavailable.
 */
export function computeRoadTravelTimeMin(
  lengthMeters: number | null | undefined,
  avgSpeedKmh: number | null | undefined,
  isClosed = false
): number | null {
  if (isClosed) return null;
  if (!isFiniteNumber(lengthMeters) || !isFiniteNumber(avgSpeedKmh)) return null;
  if (lengthMeters <= 0 || avgSpeedKmh <= 0) return null;
  return roundTo((lengthMeters / 1000) / (avgSpeedKmh / 60), 2);
}

/**
 * Computes flow-weighted mean road travel time across all active simulated roads
 * with valid length and speed data.
 */
export function computeFlowWeightedNetworkTravelTimeMin(
  roadFlows: Readonly<Record<string, TrafficFlow>>,
  roadsById: ReadonlyMap<string, Road>
): number | null {
  let weightedTimeSum = 0;
  let totalWeightPcu = 0;

  for (const [roadId, flow] of Object.entries(roadFlows)) {
    if (flow.congestionLevel === 'closed' || flow.avgSpeedKmh <= 0) continue;
    const road = roadsById.get(roadId);
    if (!road || road.lengthMeters <= 0) continue;

    const tt = computeRoadTravelTimeMin(road.lengthMeters, flow.avgSpeedKmh, false);
    if (tt === null) continue;

    const weight = Math.max(0, flow.pcuPerHour);
    if (weight <= 0) continue;

    weightedTimeSum += tt * weight;
    totalWeightPcu += weight;
  }

  if (totalWeightPcu <= 0) return null;
  return roundTo(weightedTimeSum / totalWeightPcu, 2);
}
