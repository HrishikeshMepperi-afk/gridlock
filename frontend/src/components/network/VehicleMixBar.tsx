import React from 'react';
import type { VehicleComposition } from '../../types/traffic';
import { formatNumber } from '../../utils/formatters';

interface VehicleMixBarProps {
  composition: VehicleComposition;
  compact?: boolean;
}

const SEGMENTS: {
  key: keyof Pick<
    VehicleComposition,
    'twoWheelerPct' | 'carPct' | 'autoRickshawPct' | 'busPct' | 'truckPct'
  >;
  label: string;
  colorClass: string;
}[] = [
  { key: 'twoWheelerPct', label: 'Two-wheelers', colorClass: 'bg-accent' },
  { key: 'carPct', label: 'Cars', colorClass: 'bg-text-muted' },
  { key: 'autoRickshawPct', label: 'Auto-rickshaws', colorClass: 'bg-flow-moderate' },
  { key: 'busPct', label: 'City buses', colorClass: 'bg-flow-free' },
  { key: 'truckPct', label: 'Trucks', colorClass: 'bg-text-secondary' },
];

export const VehicleMixBar: React.FC<VehicleMixBarProps> = ({
  composition,
  compact = false,
}) => {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-text-secondary font-medium">Vehicle mix</span>
      </div>

      <div className="h-2 w-full rounded-control overflow-hidden flex bg-bg-main gap-0.5">
        {SEGMENTS.map((seg) => (
          <div
            key={seg.key}
            className={seg.colorClass}
            style={{ width: `${composition[seg.key]}%` }}
            title={`${seg.label}: ${composition[seg.key]}%`}
          />
        ))}
      </div>

      <div className={compact ? 'grid grid-cols-2 gap-x-3 gap-y-1' : 'grid grid-cols-2 gap-2'}>
        {SEGMENTS.map((seg) => (
          <div
            key={seg.key}
            className="flex items-center justify-between text-[11px] gap-1"
          >
            <span className="flex items-center gap-1.5 text-text-secondary truncate">
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${seg.colorClass}`} />
              <span className="truncate">{seg.label}</span>
            </span>
            <span className="text-text-primary tabular-nums">
              {composition[seg.key]}%
            </span>
          </div>
        ))}
      </div>

      <div className="pt-2 border-t border-border-subtle flex items-center justify-between text-[11px] text-text-secondary">
        <span>
          Pedestrians:{' '}
          <strong className="text-text-primary font-medium tabular-nums">
            {formatNumber(composition.pedestrianPph)}/h
          </strong>
        </span>
        <span>
          Cyclists:{' '}
          <strong className="text-text-primary font-medium tabular-nums">
            {formatNumber(composition.cyclistPph)}/h
          </strong>
        </span>
      </div>
    </div>
  );
};
