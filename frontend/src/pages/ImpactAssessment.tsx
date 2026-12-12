import React from 'react';
import {
  Clock,
  Gauge,
  Bus,
  AlertOctagon,
  Download,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useProjectStore } from '../store/useProjectStore';
import { useComputedAssessment } from '../hooks/useComputedAssessment';
import {
  formatInrCrore,
  formatTimeOfDay,
  truncateLabel,
} from '../utils/formatters';
import { MetricCard } from '../components/analytics/MetricCard';
import {
  VolumeTimelineChart,
  SpeedTransitComparisonChart,
  CongestionDistributionChart,
  ModalSpeedChart,
} from '../components/analytics/ComparisonChart';
import { Button } from '../components/common/Button';

export const ImpactAssessment: React.FC = () => {
  const selectTarget = useProjectStore((s) => s.selectTarget);
  const { project, interventions, assessment } = useComputedAssessment();

  const activeScenario = project.scenarios.find(
    (sc) => sc.id === project.activeScenarioId
  );

  const pct = (modVal: number, baseVal: number) =>
    baseVal > 0 ? ((modVal - baseVal) / baseVal) * 100 : 0;

  const handleExportJson = () => {
    const payload = {
      projectCode: project.code,
      projectName: project.name,
      city: project.cityName,
      scenario: activeScenario?.name,
      evaluatedAt: formatTimeOfDay(assessment.evaluatedTimeOfDayMinutes),
      estimatedCapexInrCrore: assessment.estimatedCapexInrCrore,
      baselineMetrics: assessment.baselineMetrics,
      modifiedMetrics: assessment.modifiedMetrics,
      modalImpacts: assessment.modalImpacts,
      roadImpacts: assessment.roadImpacts,
      interventions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gridlock-impact-${project.code.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <section className="px-4 py-4 border-b border-border-subtle flex items-center justify-between gap-gap">
        <div className="min-w-0">
          <h3
            className="font-heading text-xs font-semibold text-text-primary truncate"
            title={activeScenario?.name ?? 'Scenario Impact'}
          >
            {truncateLabel(activeScenario?.name ?? 'Scenario Impact')}
          </h3>
          <div className="text-[11px] text-text-secondary tabular-nums">
            {interventions.filter((i) => i.enabled).length} active ·{' '}
            {formatInrCrore(assessment.estimatedCapexInrCrore)}
          </div>
        </div>
        <Button
          variant="secondary"
          size="xs"
          leftIcon={<Download className="w-3.5 h-3.5" />}
          onClick={handleExportJson}
        >
          Export
        </Button>
      </section>

      <section className="px-4 py-4 border-b border-border-subtle grid grid-cols-2 gap-2.5">
        <MetricCard
          label="Travel Time"
          baselineValue={assessment.baselineMetrics.avgTravelTimeMin.toFixed(1)}
          modifiedValue={assessment.modifiedMetrics.avgTravelTimeMin.toFixed(1)}
          unit="min"
          deltaPct={pct(
            assessment.modifiedMetrics.avgTravelTimeMin,
            assessment.baselineMetrics.avgTravelTimeMin
          )}
          lowerIsBetter
          icon={<Clock className="w-3.5 h-3.5" />}
        />
        <MetricCard
          label="Bus Time"
          baselineValue={assessment.baselineMetrics.publicTransportTravelTimeMin.toFixed(1)}
          modifiedValue={assessment.modifiedMetrics.publicTransportTravelTimeMin.toFixed(1)}
          unit="min"
          deltaPct={pct(
            assessment.modifiedMetrics.publicTransportTravelTimeMin,
            assessment.baselineMetrics.publicTransportTravelTimeMin
          )}
          lowerIsBetter
          icon={<Bus className="w-3.5 h-3.5" />}
        />
        <MetricCard
          label="Avg Speed"
          baselineValue={assessment.baselineMetrics.avgVehicleSpeedKmh.toFixed(1)}
          modifiedValue={assessment.modifiedMetrics.avgVehicleSpeedKmh.toFixed(1)}
          unit="km/h"
          deltaPct={pct(
            assessment.modifiedMetrics.avgVehicleSpeedKmh,
            assessment.baselineMetrics.avgVehicleSpeedKmh
          )}
          icon={<Gauge className="w-3.5 h-3.5" />}
        />
        <MetricCard
          label="Congestion"
          baselineValue={String(assessment.baselineMetrics.congestionIndex)}
          modifiedValue={String(assessment.modifiedMetrics.congestionIndex)}
          unit="/100"
          deltaPct={pct(
            assessment.modifiedMetrics.congestionIndex,
            assessment.baselineMetrics.congestionIndex
          )}
          lowerIsBetter
          icon={<AlertOctagon className="w-3.5 h-3.5" />}
        />
      </section>

      <VolumeTimelineChart data={assessment.hourlySeries} />
      <SpeedTransitComparisonChart data={assessment.hourlySeries} />
      <ModalSpeedChart records={assessment.modalImpacts} />
      <CongestionDistributionChart roadImpacts={assessment.roadImpacts} />

      {/* Corridor Impact List */}
      <section className="px-4 py-4 space-y-2.5">
        <h3 className="font-heading text-xs font-semibold text-text-primary">
          Corridor Outcomes
        </h3>
        <div className="divide-y divide-border-subtle/60">
          {assessment.roadImpacts.slice(0, 6).map((row) => (
            <button
              key={row.roadId}
              type="button"
              onClick={() => selectTarget({ type: 'road', id: row.roadId })}
              className="w-full py-2.5 px-2 -mx-2 rounded-control hover:bg-white/[0.03] text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-gap text-xs">
                <span className="font-medium text-text-primary truncate" title={row.roadName}>
                  {truncateLabel(row.roadName)}
                </span>
                <span
                  className={clsx(
                    'tabular-nums text-[11px] font-medium shrink-0',
                    row.modifiedSpeed >= row.baselineSpeed
                      ? 'text-text-primary'
                      : 'text-text-muted'
                  )}
                >
                  {row.baselineSpeed.toFixed(0)} → {row.modifiedSpeed.toFixed(0)} km/h
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
