import React from 'react';
import { Play, Pause, RotateCcw, Clock } from 'lucide-react';
import { clsx } from 'clsx';
import { useProjectStore } from '../../store/useProjectStore';
import { useSimulationRunner } from '../../hooks/useSimulationRunner';
import type { TrafficMetrics } from '../../types/traffic';
import { Button } from '../common/Button';
import { formatTimeOfDay, formatTimePeriodLabel } from '../../utils/formatters';

interface SimulationControlsProps {
  metrics: TrafficMetrics;
  baselineMetrics: TrafficMetrics;
}

export const SimulationControls: React.FC<SimulationControlsProps> = () => {
  const viewMode = useProjectStore((s) => s.viewMode);
  const setViewMode = useProjectStore((s) => s.setViewMode);
  const setTimeOfDay = useProjectStore((s) => s.setTimeOfDay);

  const { runState, startSimulation, pauseSimulation, resetSimulation } =
    useSimulationRunner();

  const isRunning = runState.status === 'running';
  const isCompleted = runState.status === 'completed';

  return (
    <div className="px-4 py-4 border-b border-border-subtle space-y-3">
      <div className="flex items-center justify-between gap-gap">
        <div className="flex items-center bg-bg-main/80 border border-border-subtle rounded-control p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('baseline')}
            className={clsx(
              'px-2.5 py-1 text-[11px] font-medium rounded-control transition-colors cursor-pointer',
              viewMode === 'baseline'
                ? 'bg-white text-black'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            Baseline
          </button>
          <button
            type="button"
            onClick={() => setViewMode('modified')}
            className={clsx(
              'px-2.5 py-1 text-[11px] font-medium rounded-control transition-colors cursor-pointer',
              viewMode === 'modified'
                ? 'bg-white text-black'
                : 'text-text-secondary hover:text-text-primary'
            )}
          >
            Proposed
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {isRunning ? (
            <Button
              variant="secondary"
              size="xs"
              leftIcon={<Pause className="w-3.5 h-3.5 text-text-primary" />}
              onClick={pauseSimulation}
            >
              Pause
            </Button>
          ) : (
            <Button
              variant="primary"
              size="xs"
              leftIcon={<Play className="w-3.5 h-3.5 fill-current" />}
              onClick={startSimulation}
            >
              {runState.status === 'paused' ? 'Resume' : 'Run'}
            </Button>
          )}
          <Button
            variant="secondary"
            size="xs"
            leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            onClick={resetSimulation}
            aria-label="Reset simulation"
            title="Reset"
          />
        </div>
      </div>

      {/* Progress */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-text-secondary truncate">{runState.currentPhase}</span>
          <span className="text-text-primary tabular-nums shrink-0 ml-2">
            {Math.round(runState.progress)}%
          </span>
        </div>
        <div className="h-1.5 w-full rounded-control bg-bg-main overflow-hidden">
          <div
            className={clsx(
              'h-full transition-all duration-100',
              isCompleted ? 'bg-white' : isRunning ? 'bg-white/80' : 'bg-text-muted'
            )}
            style={{ width: `${runState.progress}%` }}
          />
        </div>
      </div>

      {/* Time of day */}
      <div className="space-y-1.5 pt-1 border-t border-border-subtle">
        <div className="flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-text-primary font-medium tabular-nums">
            <Clock className="w-3.5 h-3.5 text-accent" />
            {formatTimeOfDay(runState.timeOfDayMinutes)}
          </span>
          <span className="text-text-secondary">
            {formatTimePeriodLabel(runState.timeOfDayMinutes)}
          </span>
        </div>
        <input
          type="range"
          aria-label="Time of day"
          min={360}
          max={1320}
          step={15}
          value={runState.timeOfDayMinutes}
          onChange={(e) => setTimeOfDay(Number(e.target.value))}
          className="w-full gis-slider"
        />
      </div>
    </div>
  );
};
