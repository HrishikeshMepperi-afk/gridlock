import React from 'react';
import {
  Bus,
  Ban,
  TrafficCone,
  Gauge,
  Footprints,
  GitFork,
  Trash2,
  Power,
  Crosshair,
} from 'lucide-react';
import { clsx } from 'clsx';
import type { Intervention, InterventionType } from '../../types/simulation';
import { formatInrLakhs, truncateLabel } from '../../utils/formatters';

interface InterventionCardProps {
  intervention: Intervention;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  onFocusTarget: (target: { type: 'road' | 'intersection'; id: string }) => void;
}

const META: Record<
  InterventionType,
  { icon: React.ComponentType<{ className?: string }>; color: string; bg: string }
> = {
  bus_lane: { icon: Bus, color: 'text-text-primary', bg: 'bg-white/10 border-border-strong' },
  road_closure: { icon: Ban, color: 'text-text-primary', bg: 'bg-white/10 border-border-strong' },
  signal_timing: { icon: TrafficCone, color: 'text-text-primary', bg: 'bg-white/10 border-border-strong' },
  speed_limit: { icon: Gauge, color: 'text-text-primary', bg: 'bg-white/10 border-border-strong' },
  footpath_improvement: { icon: Footprints, color: 'text-text-primary', bg: 'bg-white/10 border-border-strong' },
  junction_redesign: { icon: GitFork, color: 'text-text-primary', bg: 'bg-white/10 border-border-strong' },
  road_widening: { icon: Gauge, color: 'text-text-primary', bg: 'bg-white/10 border-border-strong' },
  one_way_conversion: { icon: GitFork, color: 'text-text-primary', bg: 'bg-white/10 border-border-strong' },
  parking_restriction: { icon: Ban, color: 'text-text-primary', bg: 'bg-white/10 border-border-strong' },
  two_wheeler_auto_bay: { icon: Bus, color: 'text-text-primary', bg: 'bg-white/10 border-border-strong' },
};

export const InterventionCard: React.FC<InterventionCardProps> = ({
  intervention,
  onToggle,
  onRemove,
  onFocusTarget,
}) => {
  const meta = META[intervention.type] ?? META.bus_lane;
  const Icon = meta.icon;

  return (
    <div
      className={clsx(
        'py-3 transition-opacity',
        !intervention.enabled && 'opacity-60'
      )}
    >
      <div className="flex items-start justify-between gap-gap">
        <div className="flex items-start gap-gap min-w-0">
          <div className="p-1.5 rounded-control bg-white/[0.06] shrink-0 mt-0.5">
            <Icon className={clsx('w-3.5 h-3.5', meta.color)} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-text-primary truncate" title={intervention.label}>
              {truncateLabel(intervention.label)}
            </div>
            <button
              type="button"
              onClick={() =>
                onFocusTarget({
                  type: intervention.targetType,
                  id: intervention.targetId,
                })
              }
              className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-accent hover:underline truncate max-w-full cursor-pointer"
              title={intervention.targetName}
            >
              <Crosshair className="w-3 h-3 shrink-0" />
              <span className="truncate">{truncateLabel(intervention.targetName)}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggle(intervention.id)}
            title={intervention.enabled ? 'Disable intervention' : 'Enable intervention'}
            className={clsx(
              'p-1 rounded-control transition-colors cursor-pointer',
              intervention.enabled
                ? 'text-text-primary hover:bg-bg-elevated'
                : 'text-text-muted hover:text-text-primary hover:bg-bg-elevated'
            )}
          >
            <Power className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onRemove(intervention.id)}
            title="Remove intervention"
            className="p-1 rounded-control text-text-secondary hover:text-text-primary hover:bg-bg-elevated transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-2 pt-2 border-t border-border-subtle flex items-center justify-between gap-gap text-[11px] text-text-secondary">
        <span className="truncate">{intervention.summary}</span>
        <span className="text-[11px] text-text-muted shrink-0 tabular-nums">
          {formatInrLakhs(intervention.estimatedCostInrLakhs)}
        </span>
      </div>
    </div>
  );
};
