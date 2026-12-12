import React from 'react';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { clsx } from 'clsx';

interface MetricCardProps {
  label: string;
  baselineValue: string;
  modifiedValue: string;
  unit?: string;
  deltaPct: number;
  lowerIsBetter?: boolean;
  icon?: React.ReactNode;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  baselineValue,
  modifiedValue,
  unit,
  deltaPct,
  lowerIsBetter = false,
  icon,
}) => {
  const isNeutral = Math.abs(deltaPct) < 0.4;
  const isPositiveOutcome = lowerIsBetter ? deltaPct < 0 : deltaPct > 0;

  return (
    <div className="p-3 rounded-control bg-white/[0.03] flex flex-col justify-between gap-gap">
      <div className="flex items-center justify-between gap-gap">
        <span className="text-[11px] font-medium text-text-secondary truncate">{label}</span>
        {icon && <span className="shrink-0 text-accent">{icon}</span>}
      </div>

      <div className="flex items-baseline justify-between gap-gap">
        <div className="flex items-baseline gap-1">
          <span className="text-lg font-semibold text-text-primary tabular-nums tracking-tight">
            {modifiedValue}
          </span>
          {unit && <span className="text-[11px] text-text-muted">{unit}</span>}
        </div>

        <span
          className={clsx(
            'inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-control text-[11px] font-medium tabular-nums border',
            isNeutral
              ? 'bg-bg-elevated text-text-secondary border-border-subtle'
              : isPositiveOutcome
                ? 'bg-white/12 text-text-primary border-border-strong'
                : 'bg-bg-elevated text-text-muted border-border-subtle'
          )}
        >
          {isNeutral ? (
            <Minus className="w-3 h-3" />
          ) : deltaPct > 0 ? (
            <TrendingUp className="w-3 h-3" />
          ) : (
            <TrendingDown className="w-3 h-3" />
          )}
          {deltaPct > 0 ? '+' : ''}
          {deltaPct.toFixed(1)}%
        </span>
      </div>

      <div className="pt-1.5 border-t border-border-subtle flex items-center justify-between text-[11px] text-text-muted">
        <span>Baseline</span>
        <span className="text-text-secondary tabular-nums">
          {baselineValue}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>
    </div>
  );
};
