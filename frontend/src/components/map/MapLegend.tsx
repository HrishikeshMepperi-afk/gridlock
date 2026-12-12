import React from 'react';

const CONGESTION_SCALE = [
  { label: 'Free flow', range: '< 45%', colorClass: 'bg-flow-free' },
  { label: 'Moderate', range: '45–72%', colorClass: 'bg-flow-moderate' },
  { label: 'Congested', range: '> 72%', colorClass: 'bg-flow-congested' },
];

export const MapLegend: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div className="space-y-2">
      <h3 className="font-heading text-xs font-semibold text-text-primary">Legend</h3>

      <div className="space-y-2.5">
        <div
          className="h-2 w-full rounded-control"
          style={{
            background:
              'linear-gradient(90deg, rgba(34,197,94,0.8) 0%, rgba(234,179,8,0.85) 45%, rgba(249,115,22,0.9) 72%, rgba(239,68,68,0.95) 100%)',
          }}
        />
        <div className="space-y-1.5">
          {CONGESTION_SCALE.map((item) => (
            <div key={item.label} className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-text-primary">
                <span className={`w-2.5 h-1 rounded-control inline-block ${item.colorClass}`} />
                {item.label}
              </span>
              <span className="text-text-muted tabular-nums">{item.range}</span>
            </div>
          ))}
        </div>
      </div>

      {!compact && (
        <div className="pt-2.5 border-t border-border-subtle/60 space-y-1.5 text-xs">
          <div className="flex items-center gap-2 text-text-primary">
            <span className="w-3.5 h-0.5 bg-accent inline-block" />
            Transit / Metro Corridor
          </div>
          <div className="flex items-center gap-2 text-text-primary">
            <span className="w-3.5 h-0.5 border-t-2 border-dashed border-flow-congested inline-block" />
            Restricted Zone
          </div>
          <div className="flex items-center gap-2 text-text-primary">
            <span className="inline-flex flex-col items-center justify-center gap-0.5 w-3.5 py-0.5 rounded bg-bg-elevated">
              <span className="w-1 h-1 rounded-full bg-flow-congested" />
              <span className="w-1 h-1 rounded-full bg-flow-moderate" />
              <span className="w-1 h-1 rounded-full bg-flow-free" />
            </span>
            Signalised Junction
          </div>
        </div>
      )}
    </div>
  );
};
