import React from 'react';
import { Navigation, Trash2 } from 'lucide-react';
import { clsx } from 'clsx';
import type { CityNetwork } from '../../types/simulation';
import type { TrafficFlow } from '../../types/traffic';
import type { SelectedTarget } from '../../store/useProjectStore';
import {
  formatDelta,
  formatNumber,
  formatRoadType,
  getCongestionColor,
  getCongestionLabel,
  truncateLabel,
} from '../../utils/formatters';
import { Badge } from '../common/Badge';
import { VehicleMixBar } from '../network/VehicleMixBar';

interface TargetInspectorProps {
  network: CityNetwork;
  flows: Record<string, TrafficFlow>;
  selectedTarget: SelectedTarget | null;
  isBaselineView: boolean;
  onRemoveRoad?: (roadId: string) => void;
}

export const TargetInspector: React.FC<TargetInspectorProps> = ({
  network,
  flows,
  selectedTarget,
  isBaselineView,
  onRemoveRoad,
}) => {
  const selectedRoad =
    selectedTarget?.type === 'road'
      ? network.roads.find((r) => r.id === selectedTarget.id)
      : undefined;
  const selectedIntersection =
    selectedTarget?.type === 'intersection'
      ? network.intersections.find((i) => i.id === selectedTarget.id)
      : undefined;
  const flow = selectedRoad ? flows[selectedRoad.id] : undefined;

  if (selectedRoad && flow) {
    const congestionColor = getCongestionColor(flow.congestionLevel);
    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <h3
              className="text-xs font-semibold text-text-primary leading-snug"
              title={selectedRoad.name}
            >
              {truncateLabel(selectedRoad.name)}
            </h3>
            <div className="flex items-center gap-1.5 shrink-0">
              <Badge
                tone={
                  flow.congestionLevel === 'low'
                    ? 'success'
                    : flow.congestionLevel === 'medium'
                      ? 'warning'
                      : flow.congestionLevel === 'closed'
                        ? 'neutral'
                        : 'danger'
                }
                dot
              >
                {flow.isClosed ? 'Restricted' : `LOS ${flow.levelOfService}`}
              </Badge>
              {onRemoveRoad && (
                <button
                  type="button"
                  onClick={() => onRemoveRoad(selectedRoad.id)}
                  aria-label="Remove road from project"
                  title="Remove road from project"
                  className="w-6 h-6 rounded-control flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-bg-glass-hover transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-text-secondary">
            <span>{selectedRoad.locality}</span>
            <span className="text-text-muted">·</span>
            <span>{formatRoadType(selectedRoad.roadType)}</span>
            <span className="text-text-muted">·</span>
            <span className="tabular-nums">
              {selectedRoad.lanes}L ({selectedRoad.carriagewayWidthM}m)
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-text-secondary">
              Load ({getCongestionLabel(flow.congestionLevel)})
            </span>
            <span className="font-semibold tabular-nums text-text-primary">
              {flow.isClosed ? 'Restricted' : `${Math.round(flow.congestionScore * 100)}%`}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-control bg-bg-main overflow-hidden">
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.round(flow.congestionScore * 100))}%`,
                backgroundColor: congestionColor,
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-control bg-white/[0.03] space-y-1">
            <div className="text-[10px] text-text-muted">Traffic Flow</div>
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-xs font-semibold text-text-primary tabular-nums">
                {formatNumber(flow.pcuPerHour)}
              </span>
              <span className="text-[10px] text-text-muted">PCU/h</span>
            </div>
            {!isBaselineView && flow.volumeDeltaPct !== 0 && (
              <div className="text-[10px] tabular-nums text-text-secondary">
                {formatDelta(flow.volumeDeltaPct)} vs base
              </div>
            )}
          </div>

          <div className="p-3 rounded-control bg-white/[0.03] space-y-1">
            <div className="text-[10px] text-text-muted">Average Speed</div>
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-xs font-semibold text-text-primary tabular-nums">
                {flow.avgSpeedKmh.toFixed(1)}
              </span>
              <span className="text-[10px] text-text-muted">km/h</span>
            </div>
            {!isBaselineView && flow.speedDeltaPct !== 0 && (
              <div
                className={clsx(
                  'text-[10px] tabular-nums',
                  flow.speedDeltaPct >= 0 ? 'text-text-primary' : 'text-text-muted'
                )}
              >
                {formatDelta(flow.speedDeltaPct)} vs base
              </div>
            )}
          </div>

          <div className="p-3 rounded-control bg-white/[0.03] space-y-1">
            <div className="text-[10px] text-text-muted">Bus Speed</div>
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold text-text-primary tabular-nums">
                {selectedRoad.hasBusRoute ? `${flow.busSpeedKmh.toFixed(1)} km/h` : 'No route'}
              </span>
            </div>
          </div>

          <div className="p-3 rounded-control bg-white/[0.03] space-y-1">
            <div className="text-[10px] text-text-muted">Footpath / Limit</div>
            <div className="flex items-baseline justify-between text-xs text-text-primary tabular-nums">
              <span>{selectedRoad.footpathWidthM}m</span>
              <span className="text-text-secondary">{flow.effectiveSpeedLimitKmh} km/h</span>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-border-subtle/60">
          <VehicleMixBar composition={flow.composition} compact />
        </div>
      </div>
    );
  }

  if (selectedIntersection) {
    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2.5">
            <h3
              className="text-xs font-semibold text-text-primary"
              title={selectedIntersection.name}
            >
              {truncateLabel(selectedIntersection.name)}
            </h3>
            <Badge
              tone={selectedIntersection.signalTiming.transitSignalPriority ? 'accent' : 'success'}
              dot
            >
              {selectedIntersection.signalTiming.transitSignalPriority ? 'Bus Priority' : 'Signalised'}
            </Badge>
          </div>
          <div className="text-[11px] text-text-secondary">
            {selectedIntersection.locality} · {selectedIntersection.connectedRoadIds.length} approaches
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-control bg-white/[0.03] space-y-1">
            <div className="text-[10px] text-text-muted">Signal Cycle</div>
            <div className="text-xs font-semibold text-text-primary tabular-nums">
              {selectedIntersection.signalTiming.cycleLengthSec}s
            </div>
          </div>
          <div className="p-3 rounded-control bg-white/[0.03] space-y-1">
            <div className="text-[10px] text-text-muted">Avg Delay</div>
            <div className="text-xs font-semibold text-text-primary tabular-nums">
              {selectedIntersection.avgDelaySec}s / veh
            </div>
          </div>
          <div className="p-3 rounded-control bg-white/[0.03] space-y-1">
            <div className="text-[10px] text-text-muted">Peak Queue</div>
            <div className="text-xs font-semibold text-text-primary tabular-nums">
              {selectedIntersection.queueLengthMeters} m
            </div>
          </div>
          <div className="p-3 rounded-control bg-white/[0.03] space-y-1">
            <div className="text-[10px] text-text-muted">Pedestrians</div>
            <div className="text-xs font-semibold text-text-primary tabular-nums">
              {formatNumber(selectedIntersection.pedestrianVolumePph)}/h
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="py-5 text-center">
      <Navigation className="w-4 h-4 text-text-muted mx-auto mb-1.5" />
      <p className="text-xs text-text-secondary">
        Select a road corridor or junction on the map to inspect telemetry.
      </p>
    </div>
  );
};
