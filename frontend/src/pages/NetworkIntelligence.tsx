import React, { useMemo, useState } from 'react';
import { RotateCcw, Search, Trash2 } from 'lucide-react';
import { useComputedAssessment } from '../hooks/useComputedAssessment';
import { getActiveProject, useProjectStore } from '../store/useProjectStore';
import {
  formatNumber,
  getCongestionColor,
  getCongestionLabel,
  truncateLabel,
} from '../utils/formatters';
import { MapLayers } from '../components/map/MapLayers';
import { MapLegend } from '../components/map/MapLegend';
import { CongestionDistributionChart } from '../components/analytics/ComparisonChart';

const EMPTY_IDS: string[] = [];

export const NetworkIntelligence: React.FC = () => {
  const activeProject = useProjectStore(getActiveProject);
  const selectedTarget = useProjectStore((s) => s.selectedTarget);
  const selectTarget = useProjectStore((s) => s.selectTarget);
  const viewMode = useProjectStore((s) => s.viewMode);
  const removeRoadFromProject = useProjectStore((s) => s.removeRoadFromProject);
  const restoreRemovedRoads = useProjectStore((s) => s.restoreRemovedRoads);
  const removedRoadIdsByProject = useProjectStore(
    (s) => s.removedRoadIdsByProject
  );

  const removedIds = removedRoadIdsByProject[activeProject.id] ?? EMPTY_IDS;

  const { network, assessment } = useComputedAssessment();
  const [searchQuery, setSearchQuery] = useState('');

  const activeFlows =
    viewMode === 'baseline' ? assessment.baselineFlows : assessment.modifiedFlows;

  const rankedRoads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...network.roads]
      .filter(
        (r) =>
          !q ||
          r.name.toLowerCase().includes(q) ||
          r.locality.toLowerCase().includes(q) ||
          r.roadType.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const ca = activeFlows[a.id]?.congestionScore ?? 0;
        const cb = activeFlows[b.id]?.congestionScore ?? 0;
        return cb - ca;
      });
  }, [network.roads, searchQuery, activeFlows]);

  return (
    <div>
      <section className="px-4 py-4 border-b border-border-subtle">
        <MapLayers />
      </section>

      <CongestionDistributionChart roadImpacts={assessment.roadImpacts} />

      <section className="px-4 py-4 border-b border-border-subtle">
        <MapLegend compact />
      </section>

      <section className="px-4 py-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <h3 className="font-heading font-semibold text-text-primary">
            Corridors by congestion ({rankedRoads.length})
          </h3>
          {removedIds.length > 0 && (
            <button
              type="button"
              onClick={restoreRemovedRoads}
              className="inline-flex items-center gap-1 text-[11px] text-text-secondary hover:text-text-primary cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Restore ({removedIds.length})
            </button>
          )}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search corridors or localities..."
            className="w-full h-8 pl-8 pr-2.5 bg-bg-main/80 border border-border-subtle rounded-control text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
          />
        </div>

        <div className="divide-y divide-border-subtle/60">
          {rankedRoads.map((road) => {
            const st = activeFlows[road.id];
            const isSelected =
              selectedTarget?.type === 'road' && selectedTarget.id === road.id;
            const statusColor = st
              ? getCongestionColor(st.congestionLevel)
              : undefined;
            return (
              <div
                key={road.id}
                className={`py-2.5 px-2 -mx-2 rounded-control flex items-start justify-between gap-2 transition-colors ${
                  isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectTarget({ type: 'road', id: road.id })}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-gap">
                    <span
                      className="text-xs font-medium text-text-primary leading-snug truncate"
                      title={road.name}
                    >
                      {truncateLabel(road.name)}
                    </span>
                    {st && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-text-secondary shrink-0">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: statusColor }}
                        />
                        {getCongestionLabel(st.congestionLevel)}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-text-secondary tabular-nums">
                    <span>{road.locality}</span>
                    <span>{formatNumber(st?.pcuPerHour ?? 0)} PCU/h</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => removeRoadFromProject(road.id)}
                  aria-label={`Remove ${road.name}`}
                  title="Remove road from project"
                  className="p-1.5 rounded-control text-text-muted hover:text-text-primary hover:bg-bg-glass-hover transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
