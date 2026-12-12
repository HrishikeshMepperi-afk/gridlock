import React from 'react';
import { Route, Undo2, Trash2, Check, X, Crosshair } from 'lucide-react';
import { getActiveProject, useProjectStore } from '../../store/useProjectStore';
import { Button } from '../common/Button';
import { truncateLabel } from '../../utils/formatters';
import {
  buildCurvedRoadCoordinates,
  computePolylineLengthMeters,
} from '../../utils/roadCurve';
import type { Road, RoadType } from '../../types/traffic';

const EMPTY_ROADS: Road[] = [];

export const RoadDrawPanel: React.FC = () => {
  const activeProject = useProjectStore(getActiveProject);
  const customRoadsByProject = useProjectStore((s) => s.customRoadsByProject);
  const customRoads = customRoadsByProject[activeProject.id] ?? EMPTY_ROADS;
  const roadDraw = useProjectStore((s) => s.roadDraw);
  const startRoadDraw = useProjectStore((s) => s.startRoadDraw);
  const cancelRoadDraw = useProjectStore((s) => s.cancelRoadDraw);
  const undoRoadAnchor = useProjectStore((s) => s.undoRoadAnchor);
  const clearRoadDraft = useProjectStore((s) => s.clearRoadDraft);
  const setRoadDrawOptions = useProjectStore((s) => s.setRoadDrawOptions);
  const commitCustomRoad = useProjectStore((s) => s.commitCustomRoad);
  const removeCustomRoad = useProjectStore((s) => s.removeCustomRoad);
  const selectTarget = useProjectStore((s) => s.selectTarget);

  const previewCoords = roadDraw.active
    ? buildCurvedRoadCoordinates(
        roadDraw.anchors,
        roadDraw.bendMidpoints,
        roadDraw.smoothness
      )
    : [];
  const previewLengthM =
    previewCoords.length >= 2 ? computePolylineLengthMeters(previewCoords) : 0;

  return (
    <section className="px-4 py-4 border-b border-border-subtle space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-heading text-xs font-semibold text-text-primary">
          Manual Road Builder ({customRoads.length})
        </h3>
        {!roadDraw.active ? (
          <Button
            variant="secondary"
            size="xs"
            leftIcon={<Route className="w-3.5 h-3.5" />}
            onClick={startRoadDraw}
          >
            Draw Curved Road
          </Button>
        ) : (
          <button
            type="button"
            onClick={cancelRoadDraw}
            className="text-[11px] text-text-secondary hover:text-text-primary inline-flex items-center gap-0.5 cursor-pointer"
          >
            <X className="w-3 h-3" /> Cancel
          </button>
        )}
      </div>

      {roadDraw.active && (
        <div className="pt-1 space-y-3">
          <div className="text-[11px] text-text-secondary leading-relaxed">
            Click on the <strong className="text-text-primary">{activeProject.cityName}</strong> map to place anchor points. Drag white vertices or amber midpoint handles to bend the road curve.
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-[11px]">
            <div className="p-2.5 rounded-control bg-white/[0.03]">
              <div className="text-text-muted">Points</div>
              <div className="text-xs font-semibold text-text-primary tabular-nums mt-0.5">
                {roadDraw.anchors.length}
              </div>
            </div>
            <div className="p-2.5 rounded-control bg-white/[0.03]">
              <div className="text-text-muted">Length</div>
              <div className="text-xs font-semibold text-text-primary tabular-nums mt-0.5">
                {previewLengthM >= 1000
                  ? `${(previewLengthM / 1000).toFixed(2)} km`
                  : `${previewLengthM} m`}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] text-text-secondary">
              Road Name
            </label>
            <input
              type="text"
              value={roadDraw.roadName}
              onChange={(e) => setRoadDrawOptions({ roadName: e.target.value })}
              placeholder="e.g., New Bypass Link"
              className="w-full h-8 px-2.5 bg-bg-surface border border-border-subtle rounded-control text-xs text-text-primary focus:outline-none focus:border-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-gap">
            <div className="space-y-1">
              <label className="block text-[11px] text-text-secondary">Type</label>
              <select
                value={roadDraw.roadType}
                onChange={(e) =>
                  setRoadDrawOptions({ roadType: e.target.value as RoadType })
                }
                className="w-full h-8 px-2 bg-bg-surface border border-border-subtle rounded-control text-[11px] text-text-primary"
              >
                <option value="arterial">Arterial Road</option>
                <option value="boulevard">Major Corridor</option>
                <option value="transit_corridor">Transit Corridor</option>
                <option value="collector">Collector Street</option>
                <option value="flyover">Flyover / Elevated</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] text-text-secondary">Lanes</label>
              <select
                value={roadDraw.lanes}
                onChange={(e) =>
                  setRoadDrawOptions({ lanes: Number(e.target.value) })
                }
                className="w-full h-8 px-2 bg-bg-surface border border-border-subtle rounded-control text-[11px] text-text-primary"
              >
                <option value={2}>2 Lanes</option>
                <option value={4}>4 Lanes</option>
                <option value={6}>6 Lanes</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-text-secondary">Curve Smoothness</span>
              <span className="text-text-primary tabular-nums">
                {Math.round((roadDraw.smoothness / 0.65) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.65}
              step={0.05}
              value={roadDraw.smoothness}
              onChange={(e) =>
                setRoadDrawOptions({ smoothness: Number(e.target.value) })
              }
              className="w-full gis-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-text-secondary">Simulated Traffic Load</span>
              <span className="text-text-primary tabular-nums">
                {roadDraw.baseVolumeVph} PCU/h
              </span>
            </div>
            <input
              type="range"
              min={800}
              max={5400}
              step={100}
              value={roadDraw.baseVolumeVph}
              onChange={(e) =>
                setRoadDrawOptions({ baseVolumeVph: Number(e.target.value) })
              }
              className="w-full gis-slider"
            />
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-gap text-[11px] text-text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={roadDraw.hasBusRoute}
                onChange={(e) =>
                  setRoadDrawOptions({ hasBusRoute: e.target.checked })
                }
                className="accent-accent"
              />
              Include city bus route
            </label>
            <label className="flex items-center gap-gap text-[11px] text-text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={roadDraw.addEndSignals}
                onChange={(e) =>
                  setRoadDrawOptions({ addEndSignals: e.target.checked })
                }
                className="accent-accent"
              />
              Place traffic signals at endpoints
            </label>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="xs"
              leftIcon={<Undo2 className="w-3.5 h-3.5" />}
              onClick={undoRoadAnchor}
              disabled={roadDraw.anchors.length === 0}
            >
              Undo
            </Button>
            <Button
              variant="ghost"
              size="xs"
              onClick={clearRoadDraft}
              disabled={roadDraw.anchors.length === 0}
            >
              Clear
            </Button>
            <Button
              variant="primary"
              size="xs"
              fullWidth
              leftIcon={<Check className="w-3.5 h-3.5" />}
              onClick={() => commitCustomRoad()}
              disabled={roadDraw.anchors.length < 2}
            >
              Add &amp; Simulate
            </Button>
          </div>
        </div>
      )}

      {customRoads.length > 0 && (
        <div className="divide-y divide-border-subtle/60">
          {customRoads.map((road) => (
            <div
              key={road.id}
              className="py-2 flex items-center justify-between gap-2"
            >
              <button
                type="button"
                onClick={() => selectTarget({ type: 'road', id: road.id })}
                className="min-w-0 text-left flex items-center gap-1.5 text-xs text-text-primary hover:underline cursor-pointer"
                title={road.name}
              >
                <Crosshair className="w-3 h-3 text-text-secondary shrink-0" />
                <span className="truncate font-medium">
                  {truncateLabel(road.name)}
                </span>
              </button>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] text-text-muted tabular-nums">
                  {road.lanes}L · {road.lengthMeters}m
                </span>
                <button
                  type="button"
                  onClick={() => removeCustomRoad(road.id)}
                  aria-label="Remove custom road"
                  className="p-1 rounded-control text-text-secondary hover:text-text-primary hover:bg-bg-elevated cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
