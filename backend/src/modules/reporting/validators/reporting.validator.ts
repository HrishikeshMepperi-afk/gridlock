import { ConflictError, ValidationError } from '../../../utils/errors.js';
import type { AssessmentComputationContext } from '../types/reporting.types.js';

/**
 * Validates that baseline and proposed scenarios and simulation runs belong to the
 * same planning project and share compatible study-area and time-of-day assumptions.
 */
export function validateSimulationCompatibility(
  ctx: AssessmentComputationContext
): void {
  const {
    project,
    baselineScenario,
    proposedScenario,
    baselineSimulation,
    proposedSimulation,
    baselineResult,
    proposedResult,
  } = ctx;

  if (baselineScenario.projectId !== project.id) {
    throw new ValidationError('Baseline scenario does not belong to the specified project', [
      { field: 'baselineScenarioId', message: 'Scenario belongs to a different project' },
    ]);
  }

  if (proposedScenario.projectId !== project.id) {
    throw new ValidationError('Proposed scenario does not belong to the specified project', [
      { field: 'proposedScenarioId', message: 'Scenario belongs to a different project' },
    ]);
  }

  if (!baselineScenario.isBaseline) {
    throw new ValidationError('The specified baselineScenarioId is not marked as a baseline scenario', [
      { field: 'baselineScenarioId', message: 'Expected a baseline scenario (isBaseline = true)' },
    ]);
  }

  if (proposedScenario.isBaseline) {
    throw new ValidationError('Cannot use a baseline scenario as the proposed scenario', [
      { field: 'proposedScenarioId', message: 'Proposed scenario must not be a baseline scenario' },
    ]);
  }

  if (baselineSimulation.projectId !== project.id) {
    throw new ValidationError('Baseline simulation does not belong to the specified project', [
      { field: 'baselineSimulationId', message: 'Simulation belongs to a different project' },
    ]);
  }

  if (proposedSimulation.projectId !== project.id) {
    throw new ValidationError('Proposed simulation does not belong to the specified project', [
      { field: 'proposedSimulationId', message: 'Simulation belongs to a different project' },
    ]);
  }

  if (baselineSimulation.scenarioId !== baselineScenario.id) {
    throw new ValidationError(
      'Baseline simulation does not match the specified baseline scenario',
      [
        {
          field: 'baselineSimulationId',
          message: 'Simulation scenarioId does not match baselineScenarioId',
        },
      ]
    );
  }

  if (proposedSimulation.scenarioId !== proposedScenario.id) {
    throw new ValidationError(
      'Proposed simulation does not match the specified proposed scenario',
      [
        {
          field: 'proposedSimulationId',
          message: 'Simulation scenarioId does not match proposedScenarioId',
        },
      ]
    );
  }

  if (baselineSimulation.status !== 'completed') {
    throw new ConflictError(
      `Baseline simulation '${baselineSimulation.id}' is not completed (current status: ${baselineSimulation.status}).`
    );
  }

  if (proposedSimulation.status !== 'completed') {
    throw new ConflictError(
      `Proposed simulation '${proposedSimulation.id}' is not completed (current status: ${proposedSimulation.status}).`
    );
  }

  const baseCity = baselineSimulation.inputConfig?.cityId;
  const propCity = proposedSimulation.inputConfig?.cityId;
  if (baseCity && baseCity !== project.cityId) {
    throw new ConflictError(
      'Baseline simulation study area (cityId) does not match the project city.'
    );
  }
  if (propCity && propCity !== project.cityId) {
    throw new ConflictError(
      'Proposed simulation study area (cityId) does not match the project city.'
    );
  }
  if (baseCity && propCity && baseCity !== propCity) {
    throw new ConflictError(
      'Baseline and proposed simulations were executed on different city networks and cannot be compared.'
    );
  }

  if (baselineSimulation.timeOfDayMinutes !== proposedSimulation.timeOfDayMinutes) {
    throw new ConflictError(
      `Baseline simulation (${baselineSimulation.timeOfDayMinutes} min IST) and proposed simulation (${proposedSimulation.timeOfDayMinutes} min IST) use incompatible time-of-day demand horizons.`
    );
  }

  if (
    !baselineResult.roadFlows ||
    Object.keys(baselineResult.roadFlows).length === 0 ||
    !proposedResult.roadFlows ||
    Object.keys(proposedResult.roadFlows).length === 0
  ) {
    throw new ConflictError(
      'Both baseline and proposed simulation results must contain road flow data to compute an impact assessment.'
    );
  }
}
