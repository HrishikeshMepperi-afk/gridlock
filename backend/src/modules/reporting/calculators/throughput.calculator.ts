import type { TrafficFlow } from '../../../types/network.js';
import { roundTo } from './percentage-change.calculator.js';

export interface FlowThroughputTotals {
  totalVolumeVph: number;
  totalPcuPerHour: number;
  activeRoadCount: number;
  closedRoadCount: number;
}

export function computeThroughputFromRoadFlows(
  roadFlows: Readonly<Record<string, TrafficFlow>>
): FlowThroughputTotals {
  let totalVolumeVph = 0;
  let totalPcuPerHour = 0;
  let activeRoadCount = 0;
  let closedRoadCount = 0;

  for (const flow of Object.values(roadFlows)) {
    if (flow.congestionLevel === 'closed') {
      closedRoadCount += 1;
      continue;
    }
    activeRoadCount += 1;
    totalVolumeVph += Number.isFinite(flow.volumeVph) ? flow.volumeVph : 0;
    totalPcuPerHour += Number.isFinite(flow.pcuPerHour) ? flow.pcuPerHour : 0;
  }

  return {
    totalVolumeVph: Math.round(totalVolumeVph),
    totalPcuPerHour: roundTo(totalPcuPerHour, 1),
    activeRoadCount,
    closedRoadCount,
  };
}
