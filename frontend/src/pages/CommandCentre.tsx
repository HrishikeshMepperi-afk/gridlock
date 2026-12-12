import React from 'react';
import { Gauge, AlertOctagon, Bus, ShieldCheck } from 'lucide-react';
import { clsx } from 'clsx';
import { useProjectStore } from '../store/useProjectStore';
import { useComputedAssessment } from '../hooks/useComputedAssessment';
import { SimulationControls } from '../components/interventions/SimulationControls';
import { TargetInspector } from '../components/interventions/TargetInspector';
import {
  VolumeTimelineChart,
  CongestionDistributionChart,
} from '../components/analytics/ComparisonChart';

export const CommandCentre: React.FC = () => {
  const selectedTarget = useProjectStore((s) => s.selectedTarget);
  const viewMode = useProjectStore((s) => s.viewMode);
  const removeRoadFromProject = useProjectStore((s) => s.removeRoadFromProject);

  const { network, assessment } = useComputedAssessment();

  const activeFlows =
    viewMode === 'baseline' ? assessment.baselineFlows : assessment.modifiedFlows;
  const activeMetrics =
    viewMode === 'baseline' ? assessment.baselineMetrics : assessment.modifiedMetrics;
  const base = assessment.baselineMetrics;

  const kpis = [
    {
      label: 'Avg Speed',
      value: `${activeMetrics.avgVehicleSpeedKmh.toFixed(1)} km/h`,
      delta: activeMetrics.avgVehicleSpeedKmh - base.avgVehicleSpeedKmh,
      lowerIsBetter: false,
      icon: Gauge,
    },
    {
      label: 'Congestion',
      value: `${activeMetrics.congestionIndex}/100`,
      delta: activeMetrics.congestionIndex - base.congestionIndex,
      lowerIsBetter: true,
      icon: AlertOctagon,
    },
    {
      label: 'Bus Time',
      value: `${activeMetrics.publicTransportTravelTimeMin.toFixed(1)} min`,
      delta:
        activeMetrics.publicTransportTravelTimeMin -
        base.publicTransportTravelTimeMin,
      lowerIsBetter: true,
      icon: Bus,
    },
    {
      label: 'Safety Score',
      value: `${activeMetrics.pedestrianSafetyScore}/100`,
      delta: activeMetrics.pedestrianSafetyScore - base.pedestrianSafetyScore,
      lowerIsBetter: false,
      icon: ShieldCheck,
    },
  ];

  return (
    <div>
      <SimulationControls metrics={activeMetrics} baselineMetrics={base} />

      {/* Core Live Metrics */}
      <section className="px-4 py-4 border-b border-border-subtle space-y-3">
        <div className="flex items-center justify-between text-xs">
          <h3 className="font-heading font-semibold text-text-primary">
            Network Telemetry
          </h3>
          <span className="text-text-secondary">{network.cityName}</span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {kpis.map((kpi) => {
            const Icon = kpi.icon;
            const showDelta =
              viewMode === 'modified' && Math.abs(kpi.delta) >= 0.1;
            const improved = kpi.lowerIsBetter
              ? kpi.delta < 0
              : kpi.delta > 0;
            return (
              <div
                key={kpi.label}
                className="p-3 rounded-control bg-white/[0.03] space-y-1"
              >
                <div className="flex items-center justify-between text-[11px] text-text-secondary">
                  <span>{kpi.label}</span>
                  <Icon className="w-3.5 h-3.5 text-text-secondary" />
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-sm font-semibold tabular-nums text-text-primary">
                    {kpi.value}
                  </span>
                  {showDelta && (
                    <span
                      className={clsx(
                        'text-[10px] font-medium tabular-nums',
                        improved ? 'text-text-primary' : 'text-text-muted'
                      )}
                    >
                      {kpi.delta > 0 ? '+' : ''}
                      {kpi.delta.toFixed(1)}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live Data Charts */}
      <VolumeTimelineChart data={assessment.hourlySeries} />
      <CongestionDistributionChart roadImpacts={assessment.roadImpacts} />

      {/* Selected Target Telemetry */}
      <section className="px-4 py-4 space-y-3">
        <h3 className="font-heading text-xs font-semibold text-text-primary">
          Selected Element
        </h3>
        <TargetInspector
          network={network}
          flows={activeFlows}
          selectedTarget={selectedTarget}
          isBaselineView={viewMode === 'baseline'}
          onRemoveRoad={removeRoadFromProject}
        />
      </section>
    </div>
  );
};
