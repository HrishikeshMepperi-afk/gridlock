import React, { useState, useEffect } from 'react';
import {
  Bus,
  Ban,
  TrafficCone,
  Gauge,
  Footprints,
  GitFork,
  Plus,
  X,
  AlertTriangle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { clsx } from 'clsx';
import type { CityNetwork, InterventionType } from '../../types/simulation';
import type { SelectedTarget } from '../../store/useProjectStore';
import { useProjectStore } from '../../store/useProjectStore';
import { formatInrLakhs, truncateLabel } from '../../utils/formatters';
import { Button } from '../common/Button';

interface InterventionFormProps {
  network: CityNetwork;
  selectedTarget: SelectedTarget | null;
}

type SupportedFormType =
  | 'bus_lane'
  | 'signal_timing'
  | 'footpath_improvement'
  | 'road_closure'
  | 'junction_redesign'
  | 'speed_limit';

const INTERVENTION_OPTIONS: {
  type: SupportedFormType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  activeBorder: string;
  defaultCostLakhs: number;
}[] = [
  {
    type: 'bus_lane',
    label: 'Bus Lane',
    icon: Bus,
    accent: 'text-text-primary',
    activeBorder: 'border-white bg-white/12',
    defaultCostLakhs: 185,
  },
  {
    type: 'signal_timing',
    label: 'Signal & TSP',
    icon: TrafficCone,
    accent: 'text-text-primary',
    activeBorder: 'border-white bg-white/12',
    defaultCostLakhs: 52,
  },
  {
    type: 'footpath_improvement',
    label: 'Footpath & Bay',
    icon: Footprints,
    accent: 'text-text-primary',
    activeBorder: 'border-white bg-white/12',
    defaultCostLakhs: 130,
  },
  {
    type: 'road_closure',
    label: 'Restrict / Ped',
    icon: Ban,
    accent: 'text-text-primary',
    activeBorder: 'border-white bg-white/12',
    defaultCostLakhs: 240,
  },
  {
    type: 'junction_redesign',
    label: 'Junction Design',
    icon: GitFork,
    accent: 'text-text-primary',
    activeBorder: 'border-white bg-white/12',
    defaultCostLakhs: 195,
  },
  {
    type: 'speed_limit',
    label: 'Speed & Parking',
    icon: Gauge,
    accent: 'text-text-primary',
    activeBorder: 'border-white bg-white/12',
    defaultCostLakhs: 38,
  },
];

export const InterventionForm: React.FC<InterventionFormProps> = ({
  network,
  selectedTarget,
}) => {
  const addIntervention = useProjectStore((s) => s.addIntervention);
  const selectTarget = useProjectStore((s) => s.selectTarget);

  const [activeForm, setActiveForm] = useState<SupportedFormType | null>(null);

  const [busDirection, setBusDirection] = useState<'inbound' | 'outbound' | 'bidirectional'>('bidirectional');
  const [busEnforcement, setBusEnforcement] = useState<'dedicated_24h' | 'peak_only'>('dedicated_24h');
  const [busLanes, setBusLanes] = useState<1 | 2>(1);

  const [closureType, setClosureType] = useState<'full_pedestrian' | 'emergency_only' | 'peak_hours'>('full_pedestrian');
  const [allowTransit, setAllowTransit] = useState(true);

  const [junctionId, setJunctionId] = useState<string>(network.intersections[0]?.id ?? '');
  const [cycleLength, setCycleLength] = useState(95);
  const [greenSplit, setGreenSplit] = useState(55);
  const [tspEnabled, setTspEnabled] = useState(true);

  const [designType, setDesignType] = useState<'channelised_left' | 'protected_pedestrian' | 'bus_queue_jump'>('channelised_left');
  const [signalSync, setSignalSync] = useState(true);

  const [footpathWidth, setFootpathWidth] = useState(2.5);
  const [raisedCrossings, setRaisedCrossings] = useState(true);
  const [autoBay, setAutoBay] = useState(true);

  const [newSpeedLimit, setNewSpeedLimit] = useState(30);
  const [trafficCalming, setTrafficCalming] = useState(true);
  const [noParking, setNoParking] = useState(true);

  const selectedRoad =
    selectedTarget?.type === 'road'
      ? network.roads.find((r) => r.id === selectedTarget.id)
      : undefined;
  const selectedIntersection =
    selectedTarget?.type === 'intersection'
      ? network.intersections.find((i) => i.id === selectedTarget.id)
      : undefined;

  useEffect(() => {
    if (selectedIntersection) {
      setJunctionId(selectedIntersection.id);
      setCycleLength(selectedIntersection.signalTiming.cycleLengthSec);
      setGreenSplit(selectedIntersection.signalTiming.greenSplitPercent);
      setTspEnabled(selectedIntersection.signalTiming.transitSignalPriority);
    } else if (selectedRoad) {
      setNewSpeedLimit(Math.max(25, selectedRoad.speedLimitKmh - 10));
      const connected = network.intersections.find((i) =>
        i.connectedRoadIds.includes(selectedRoad.id)
      );
      if (connected) setJunctionId(connected.id);
    }
  }, [selectedRoad, selectedIntersection, network.intersections]);

  const isJunctionForm =
    activeForm === 'signal_timing' || activeForm === 'junction_redesign';

  const handleApply = () => {
    if (!activeForm) return;
    const meta = INTERVENTION_OPTIONS.find((o) => o.type === activeForm);
    const costLakhs = meta?.defaultCostLakhs ?? 60;

    if (isJunctionForm) {
      const targetNode =
        selectedIntersection ??
        network.intersections.find((i) => i.id === junctionId) ??
        network.intersections[0];
      if (!targetNode) return;

      if (activeForm === 'signal_timing') {
        addIntervention({
          targetType: 'intersection',
          targetId: targetNode.id,
          targetName: targetNode.name,
          type: 'signal_timing',
          label: tspEnabled ? 'Bus Priority Signal Retiming' : 'Signal Phase Retiming',
          summary: `${cycleLength}s cycle · ${greenSplit}% split${tspEnabled ? ' · Bus Priority' : ''}`,
          enabled: true,
          estimatedCostInrLakhs: costLakhs,
          config: {
            type: 'signal_timing',
            params: {
              cycleLengthSec: cycleLength,
              greenSplitPercent: greenSplit,
              transitSignalPriority: tspEnabled,
            },
          },
        });
      } else {
        const designLabels = {
          channelised_left: 'Channelised Free-Left Redesign',
          protected_pedestrian: 'Protected Pedestrian Crossing',
          bus_queue_jump: 'Bus Queue-Jump Junction',
        };
        addIntervention({
          targetType: 'intersection',
          targetId: targetNode.id,
          targetName: targetNode.name,
          type: 'junction_redesign',
          label: designLabels[designType],
          summary: `${designLabels[designType]}${signalSync ? ' · Synced signals' : ''}`,
          enabled: true,
          estimatedCostInrLakhs: costLakhs,
          config: {
            type: 'junction_redesign',
            params: {
              designType,
              signalSynchronisation: signalSync,
            },
          },
        });
      }
      setActiveForm(null);
      return;
    }

    const targetRoad = selectedRoad ?? network.roads[0];
    if (!targetRoad) return;

    if (activeForm === 'bus_lane') {
      addIntervention({
        targetType: 'road',
        targetId: targetRoad.id,
        targetName: targetRoad.name,
        type: 'bus_lane',
        label: busEnforcement === 'dedicated_24h' ? '24h Dedicated Bus Lane' : 'Peak-Hour Bus Lane',
        summary: `${busLanes} lane · ${busDirection} · ${busEnforcement === 'dedicated_24h' ? '24h' : 'Peak'}`,
        enabled: true,
        estimatedCostInrLakhs: costLakhs,
        config: {
          type: 'bus_lane',
          params: {
            direction: busDirection,
            enforcement: busEnforcement,
            lanesConverted: busLanes,
          },
        },
      });
    } else if (activeForm === 'footpath_improvement') {
      addIntervention({
        targetType: 'road',
        targetId: targetRoad.id,
        targetName: targetRoad.name,
        type: 'footpath_improvement',
        label: `${footpathWidth.toFixed(1)}m Footpath & Kerb Upgrade`,
        summary: `${footpathWidth.toFixed(1)}m footpath${raisedCrossings ? ' · Raised crossings' : ''}${autoBay ? ' · Auto bay' : ''}`,
        enabled: true,
        estimatedCostInrLakhs: costLakhs,
        config: {
          type: 'footpath_improvement',
          params: {
            targetWidthM: footpathWidth,
            raisedCrossings,
            autoRickshawBay: autoBay,
          },
        },
      });
    } else if (activeForm === 'road_closure') {
      const labels = {
        full_pedestrian: 'Pedestrian-Only Street',
        emergency_only: 'Emergency & Service Only',
        peak_hours: 'Peak Vehicle Access Restriction',
      };
      addIntervention({
        targetType: 'road',
        targetId: targetRoad.id,
        targetName: targetRoad.name,
        type: 'road_closure',
        label: labels[closureType],
        summary: `${labels[closureType]}${allowTransit ? ' · Buses permitted' : ''}`,
        enabled: true,
        estimatedCostInrLakhs: costLakhs,
        config: {
          type: 'road_closure',
          params: {
            closureType,
            allowTransit,
            detourCorridorNote: 'Diverts private traffic onto parallel corridors',
          },
        },
      });
    } else if (activeForm === 'speed_limit') {
      addIntervention({
        targetType: 'road',
        targetId: targetRoad.id,
        targetName: targetRoad.name,
        type: 'speed_limit' as InterventionType,
        label: noParking
          ? `${newSpeedLimit} km/h Calm & No-Parking Zone`
          : `${newSpeedLimit} km/h Speed Limit`,
        summary: `${newSpeedLimit} km/h${trafficCalming ? ' · Calming' : ''}${noParking ? ' · No-parking' : ''}`,
        enabled: true,
        estimatedCostInrLakhs: costLakhs,
        config: {
          type: 'speed_limit',
          params: {
            newSpeedLimitKmh: newSpeedLimit,
            trafficCalming,
            noParkingEnforcement: noParking,
          },
        },
      });
    }

    setActiveForm(null);
  };

  const activeMeta = INTERVENTION_OPTIONS.find((o) => o.type === activeForm);

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-heading text-xs font-semibold text-text-primary">Add intervention</h3>
        {activeForm && (
          <button
            type="button"
            onClick={() => setActiveForm(null)}
            className="text-[11px] text-text-secondary hover:text-text-primary inline-flex items-center gap-0.5 cursor-pointer"
          >
            <X className="w-3 h-3" /> Close
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {INTERVENTION_OPTIONS.map((btn) => {
          const Icon = btn.icon;
          const isOpen = activeForm === btn.type;
          return (
            <button
              key={btn.type}
              type="button"
              onClick={() => setActiveForm(isOpen ? null : btn.type)}
              className={clsx(
                'flex items-center gap-gap px-2.5 py-2 rounded-control border text-left transition-colors cursor-pointer',
                isOpen
                  ? btn.activeBorder
                  : 'bg-bg-surface/80 border-border-subtle hover:border-border-strong'
              )}
            >
              <Icon className={clsx('w-3.5 h-3.5 shrink-0', btn.accent)} />
              <span className="text-[11px] font-medium text-text-primary truncate">
                {btn.label}
              </span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {activeForm && activeMeta && (
          <motion.div
            key={activeForm}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16 }}
            className="overflow-hidden"
          >
            <div className="pt-3 mt-1 border-t border-border-subtle/60 space-y-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-text-primary">{activeMeta.label}</span>
                <span className="text-text-secondary tabular-nums">
                  {formatInrLakhs(activeMeta.defaultCostLakhs)}
                </span>
              </div>

              {!isJunctionForm && (
                <div className="text-[11px] text-text-secondary truncate">
                  Corridor:{' '}
                  <strong className="text-text-primary" title={selectedRoad?.name ?? network.roads[0]?.name}>
                    {truncateLabel(selectedRoad?.name ?? network.roads[0]?.name ?? '')}
                  </strong>
                </div>
              )}

              {activeForm === 'bus_lane' && (
                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-3 gap-1">
                    {(['inbound', 'outbound', 'bidirectional'] as const).map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => setBusDirection(dir)}
                        className={clsx(
                          'py-1 rounded-control text-[11px] border capitalize cursor-pointer',
                          busDirection === dir
                            ? 'bg-accent/15 border-accent text-text-primary'
                            : 'bg-bg-surface/80 border-border-subtle text-text-secondary'
                        )}
                      >
                        {dir}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-gap">
                    <select
                      value={busEnforcement}
                      onChange={(e) =>
                        setBusEnforcement(e.target.value as 'dedicated_24h' | 'peak_only')
                      }
                      className="h-8 px-2 bg-bg-surface border border-border-subtle rounded-control text-[11px] text-text-primary"
                    >
                      <option value="dedicated_24h">24h Dedicated</option>
                      <option value="peak_only">Peak Hours</option>
                    </select>
                    <select
                      value={busLanes}
                      onChange={(e) => setBusLanes(Number(e.target.value) as 1 | 2)}
                      className="h-8 px-2 bg-bg-surface border border-border-subtle rounded-control text-[11px] text-text-primary"
                    >
                      <option value={1}>1 Lane</option>
                      <option value={2}>2 Lanes</option>
                    </select>
                  </div>
                </div>
              )}

              {activeForm === 'footpath_improvement' && (
                <div className="space-y-2.5 text-xs">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-text-secondary">Footpath Width</span>
                      <span className="text-accent tabular-nums">{footpathWidth.toFixed(1)} m</span>
                    </div>
                    <input
                      type="range"
                      min={1.8}
                      max={3.5}
                      step={0.1}
                      value={footpathWidth}
                      onChange={(e) => setFootpathWidth(Number(e.target.value))}
                      className="w-full gis-slider"
                    />
                  </div>
                  <label className="flex items-center gap-gap text-[11px] text-text-primary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={raisedCrossings}
                      onChange={(e) => setRaisedCrossings(e.target.checked)}
                      className="accent-accent"
                    />
                    Raised tabletop crossings
                  </label>
                  <label className="flex items-center gap-gap text-[11px] text-text-primary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoBay}
                      onChange={(e) => setAutoBay(e.target.checked)}
                      className="accent-accent"
                    />
                    Dedicated auto &amp; feeder bay
                  </label>
                </div>
              )}

              {activeForm === 'road_closure' && (
                <div className="space-y-2.5 text-xs">
                  <select
                    value={closureType}
                    onChange={(e) =>
                      setClosureType(
                        e.target.value as 'full_pedestrian' | 'emergency_only' | 'peak_hours'
                      )
                    }
                    className="w-full h-8 px-2 bg-bg-surface border border-border-subtle rounded-control text-[11px] text-text-primary"
                  >
                    <option value="full_pedestrian">Pedestrian-Only Street</option>
                    <option value="emergency_only">Emergency &amp; Freight Only</option>
                    <option value="peak_hours">Peak Hours Restriction</option>
                  </select>
                  <label className="flex items-center gap-gap text-[11px] text-text-primary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowTransit}
                      onChange={(e) => setAllowTransit(e.target.checked)}
                      className="accent-accent"
                    />
                    Permit city buses &amp; feeders
                  </label>
                  <div className="flex items-start gap-1.5 text-[11px] text-text-secondary bg-bg-surface border border-border-subtle rounded-control p-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-text-primary" />
                    <span>Displaced private traffic redistributes to parallel streets.</span>
                  </div>
                </div>
              )}

              {isJunctionForm && (
                <div className="space-y-2.5 text-xs">
                  <select
                    value={selectedIntersection?.id ?? junctionId}
                    onChange={(e) => {
                      setJunctionId(e.target.value);
                      selectTarget({ type: 'intersection', id: e.target.value });
                    }}
                    className="w-full h-8 px-2 bg-bg-surface border border-border-subtle rounded-control text-[11px] text-text-primary"
                  >
                    {network.intersections.map((node) => (
                      <option key={node.id} value={node.id}>
                        {truncateLabel(node.name)}
                      </option>
                    ))}
                  </select>

                  {activeForm === 'signal_timing' ? (
                    <>
                      <div>
                        <div className="flex justify-between text-[11px] mb-1">
                          <span className="text-text-secondary">Cycle Length</span>
                          <span className="text-text-primary tabular-nums">{cycleLength} s</span>
                        </div>
                        <input
                          type="range"
                          min={60}
                          max={135}
                          step={5}
                          value={cycleLength}
                          onChange={(e) => setCycleLength(Number(e.target.value))}
                          className="w-full gis-slider"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[11px] mb-1">
                          <span className="text-text-secondary">Arterial Green Split</span>
                          <span className="text-text-primary tabular-nums">{greenSplit}%</span>
                        </div>
                        <input
                          type="range"
                          min={35}
                          max={70}
                          step={1}
                          value={greenSplit}
                          onChange={(e) => setGreenSplit(Number(e.target.value))}
                          className="w-full gis-slider"
                        />
                      </div>
                      <label className="flex items-center gap-gap text-[11px] text-text-primary cursor-pointer">
                        <input
                          type="checkbox"
                          checked={tspEnabled}
                          onChange={(e) => setTspEnabled(e.target.checked)}
                          className="accent-accent"
                        />
                        Enable Bus Signal Priority
                      </label>
                    </>
                  ) : (
                    <>
                      <select
                        value={designType}
                        onChange={(e) =>
                          setDesignType(
                            e.target.value as
                              | 'channelised_left'
                              | 'protected_pedestrian'
                              | 'bus_queue_jump'
                          )
                        }
                        className="w-full h-8 px-2 bg-bg-surface border border-border-subtle rounded-control text-[11px] text-text-primary"
                      >
                        <option value="channelised_left">Channelised Free-Left Islands</option>
                        <option value="protected_pedestrian">Protected Pedestrian Phase</option>
                        <option value="bus_queue_jump">Bus Queue-Jump Bay</option>
                      </select>
                      <label className="flex items-center gap-gap text-[11px] text-text-primary cursor-pointer">
                        <input
                          type="checkbox"
                          checked={signalSync}
                          onChange={(e) => setSignalSync(e.target.checked)}
                          className="accent-accent"
                        />
                        Synchronise corridor signals
                      </label>
                    </>
                  )}
                </div>
              )}

              {activeForm === 'speed_limit' && (
                <div className="space-y-2.5 text-xs">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-text-secondary">Speed Limit</span>
                      <span className="text-text-primary tabular-nums">{newSpeedLimit} km/h</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={60}
                      step={5}
                      value={newSpeedLimit}
                      onChange={(e) => setNewSpeedLimit(Number(e.target.value))}
                      className="w-full gis-slider"
                    />
                  </div>
                  <label className="flex items-center gap-gap text-[11px] text-text-primary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={trafficCalming}
                      onChange={(e) => setTrafficCalming(e.target.checked)}
                      className="accent-accent"
                    />
                    Physical speed calming
                  </label>
                  <label className="flex items-center gap-gap text-[11px] text-text-primary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={noParking}
                      onChange={(e) => setNoParking(e.target.checked)}
                      className="accent-accent"
                    />
                    Enforce no-parking zone
                  </label>
                </div>
              )}

              <Button
                variant="primary"
                size="xs"
                fullWidth
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={handleApply}
              >
                Apply Intervention
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
