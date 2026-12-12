import React from 'react';
import { clsx } from 'clsx';
import type { ModalImpactRecord } from '../../types/traffic';

interface ModalImpactChartProps {
  records: ModalImpactRecord[];
}

export const ModalImpactChart: React.FC<ModalImpactChartProps> = ({ records }) => {
  return (
    <div className="p-card rounded-control bg-bg-surface/80 border border-border-subtle space-y-2">
      <h3 className="text-xs font-semibold text-text-primary">
        Impact by Road User
      </h3>

      <div className="divide-y divide-border-subtle">
        {records.map((rec) => {
          const isBetter = rec.travelTimeDeltaPct < -0.5;
          const isWorse = rec.travelTimeDeltaPct > 0.5;
          return (
            <div key={rec.category} className="py-2 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-gap">
                <span className="font-medium text-text-primary">{rec.mode}</span>
                <span
                  className={clsx(
                    'tabular-nums font-medium',
                    isBetter
                      ? 'text-text-primary'
                      : isWorse
                        ? 'text-text-muted'
                        : 'text-text-secondary'
                  )}
                >
                  {rec.travelTimeDeltaPct > 0 ? '+' : ''}
                  {rec.travelTimeDeltaPct.toFixed(1)}% time
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-text-secondary tabular-nums">
                <span>
                  {rec.baselineSpeedKmh.toFixed(1)} → {rec.modifiedSpeedKmh.toFixed(1)} km/h
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
