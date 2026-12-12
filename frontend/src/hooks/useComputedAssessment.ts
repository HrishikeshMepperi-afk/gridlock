import { useMemo } from 'react';
import { simulationEngine } from '../services/simulationEngine';
import {
  getActiveInterventions,
  getActiveProject,
  resolveProjectNetwork,
  useProjectStore,
} from '../store/useProjectStore';

/**
 * Shared hook routing all simulation & impact calculations through `simulationEngine`.
 * Eliminates duplicated `computeNetworkState` calls across workspace and impact views.
 */
export function useComputedAssessment() {
  const activeProject = useProjectStore(getActiveProject);
  const customNetworks = useProjectStore((s) => s.customNetworks);
  const customRoadsByProject = useProjectStore((s) => s.customRoadsByProject);
  const customIntersectionsByProject = useProjectStore(
    (s) => s.customIntersectionsByProject
  );
  const removedRoadIdsByProject = useProjectStore(
    (s) => s.removedRoadIdsByProject
  );
  const timeOfDayMinutes = useProjectStore((s) => s.runState.timeOfDayMinutes);

  const network = useMemo(
    () =>
      resolveProjectNetwork(
        activeProject,
        customNetworks,
        customRoadsByProject,
        customIntersectionsByProject,
        removedRoadIdsByProject
      ),
    [
      activeProject,
      customNetworks,
      customRoadsByProject,
      customIntersectionsByProject,
      removedRoadIdsByProject,
    ]
  );
  const interventions = getActiveInterventions(activeProject);

  const assessment = useMemo(
    () =>
      simulationEngine.evaluateAssessment(
        activeProject.id,
        activeProject.activeScenarioId,
        network,
        interventions,
        timeOfDayMinutes
      ),
    [
      activeProject.id,
      activeProject.activeScenarioId,
      network,
      interventions,
      timeOfDayMinutes,
    ]
  );

  return {
    project: activeProject,
    network,
    interventions,
    assessment,
  };
}
