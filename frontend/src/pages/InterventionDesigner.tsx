import React from 'react';
import { Crosshair, Trash2 } from 'lucide-react';
import { useProjectStore } from '../store/useProjectStore';
import { useComputedAssessment } from '../hooks/useComputedAssessment';
import { formatInrCrore, truncateLabel } from '../utils/formatters';
import { InterventionForm } from '../components/interventions/InterventionForm';
import { InterventionCard } from '../components/interventions/InterventionCard';
import { RoadDrawPanel } from '../components/interventions/RoadDrawPanel';

export const InterventionDesigner: React.FC = () => {
  const setActiveScenario = useProjectStore((s) => s.setActiveScenario);
  const selectedTarget = useProjectStore((s) => s.selectedTarget);
  const selectTarget = useProjectStore((s) => s.selectTarget);
  const toggleIntervention = useProjectStore((s) => s.toggleIntervention);
  const removeIntervention = useProjectStore((s) => s.removeIntervention);
  const clearInterventions = useProjectStore((s) => s.clearInterventions);
  const removeRoadFromProject = useProjectStore((s) => s.removeRoadFromProject);

  const { project, network, interventions, assessment } = useComputedAssessment();

  const selectedRoad =
    selectedTarget?.type === 'road'
      ? network.roads.find((r) => r.id === selectedTarget.id)
      : undefined;
  const selectedIntersection =
    selectedTarget?.type === 'intersection'
      ? network.intersections.find((i) => i.id === selectedTarget.id)
      : undefined;
  const targetName = selectedRoad?.name ?? selectedIntersection?.name;

  return (
    <div>
      <section className="px-4 py-4 border-b border-border-subtle space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className="font-heading text-xs font-semibold text-text-primary shrink-0">
            Scenario
          </label>
          {targetName && (
            <div className="flex items-center gap-1 min-w-0">
              <span
                className="inline-flex items-center gap-1 text-[11px] text-text-secondary truncate"
                title={targetName}
              >
                <Crosshair className="w-3 h-3 shrink-0" />
                <span className="truncate">{truncateLabel(targetName, 22)}</span>
              </span>
              {selectedRoad && (
                <button
                  type="button"
                  onClick={() => removeRoadFromProject(selectedRoad.id)}
                  aria-label="Remove selected road from project"
                  title="Remove road from project"
                  className="p-1 rounded-control text-text-muted hover:text-text-primary hover:bg-bg-glass-hover transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>
        <select
          value={project.activeScenarioId}
          onChange={(e) => setActiveScenario(e.target.value)}
          className="w-full h-8 px-2.5 bg-bg-main/80 border border-border-subtle rounded-control text-xs text-text-primary focus:outline-none focus:border-accent cursor-pointer"
        >
          {project.scenarios
            .filter((s) => !s.isBaseline)
            .map((sc) => (
              <option key={sc.id} value={sc.id} className="bg-bg-surface">
                {sc.name}
              </option>
            ))}
        </select>
      </section>

      <RoadDrawPanel />

      <section className="px-4 py-4 border-b border-border-subtle">
        <InterventionForm network={network} selectedTarget={selectedTarget} />
      </section>

      <section className="px-4 py-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <h3 className="font-heading font-semibold text-text-primary">
            Active interventions ({interventions.length})
          </h3>
          <div className="flex items-center gap-2.5">
            {interventions.length > 0 && (
              <span className="text-[11px] text-text-secondary tabular-nums">
                {formatInrCrore(assessment.estimatedCapexInrCrore)}
              </span>
            )}
            {interventions.length > 0 && (
              <button
                type="button"
                onClick={clearInterventions}
                className="text-[11px] text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {interventions.length === 0 ? (
          <div className="py-4 text-center text-[11px] text-text-muted">
            Select a road or junction and apply an intervention above.
          </div>
        ) : (
          <div className="divide-y divide-border-subtle/60">
            {interventions.map((item) => (
              <InterventionCard
                key={item.id}
                intervention={item}
                onToggle={toggleIntervention}
                onRemove={removeIntervention}
                onFocusTarget={selectTarget}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
