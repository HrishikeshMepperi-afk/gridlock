import React from 'react';
import {
  Eye,
  EyeOff,
  Route,
  Activity,
  Bus,
  TrainFront,
  TrafficCone,
  Ban,
  Wind,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useAppStore, type MapBasemapStyle } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';
import type { MapLayerId } from '../../types/traffic';

const LAYER_ICONS: Record<MapLayerId, React.ComponentType<{ className?: string }>> = {
  roadNetwork: Route,
  trafficCongestion: Activity,
  flowParticles: Wind,
  busRoutes: Bus,
  metroCorridors: TrainFront,
  trafficSignals: TrafficCone,
  roadClosures: Ban,
};

const BASEMAP_OPTIONS: { id: MapBasemapStyle; label: string; swatch: string }[] = [
  { id: 'dark-osm', label: 'Dark', swatch: '#09090b' },
  { id: 'light-osm', label: 'Light', swatch: '#f4f4f5' },
  { id: 'original-osm', label: 'Original', swatch: '#c8facc' },
  { id: 'tactical-grid', label: 'Tactical', swatch: '#18181b' },
];

export const MapLayers: React.FC = () => {
  const layers = useProjectStore((s) => s.layers);
  const toggleLayer = useProjectStore((s) => s.toggleLayer);
  const basemapStyle = useAppStore((s) => s.basemapStyle);
  const setBasemapStyle = useAppStore((s) => s.setBasemapStyle);

  const visibleCount = layers.filter((l) => l.visible).length;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <h3 className="font-heading text-xs font-semibold text-text-primary">
          Map Style
        </h3>
        <div className="grid grid-cols-4 gap-1.5">
          {BASEMAP_OPTIONS.map((opt) => {
            const active = basemapStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBasemapStyle(opt.id)}
                className={clsx(
                  'px-2 py-2 rounded-control border text-[11px] font-medium flex flex-col items-center gap-1.5 transition-colors cursor-pointer',
                  active
                    ? 'bg-white text-black border-white'
                    : 'bg-white/[0.03] border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong'
                )}
              >
                <span
                  className="w-4 h-4 rounded-full border border-white/25 shrink-0"
                  style={{ backgroundColor: opt.swatch }}
                />
                <span className="truncate">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-heading text-xs font-semibold text-text-primary">
            Map layers
          </h3>
          <span className="text-xs text-text-muted tabular-nums">
            {visibleCount}/{layers.length}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {layers.map((layer) => {
            const Icon = LAYER_ICONS[layer.id];
            return (
              <button
                key={layer.id}
                type="button"
                onClick={() => toggleLayer(layer.id)}
                className={clsx(
                  'w-full flex items-center gap-2 px-2.5 py-2 rounded-control border text-left transition-colors cursor-pointer group',
                  layer.visible
                    ? 'bg-bg-surface/80 border-border-subtle hover:border-border-strong'
                    : 'bg-transparent border-border-subtle/50 opacity-50 hover:opacity-85'
                )}
              >
                <Icon
                  className={clsx(
                    'w-3.5 h-3.5 shrink-0',
                    layer.visible ? 'text-text-primary' : 'text-text-muted'
                  )}
                />
                <span
                  className={clsx(
                    'text-[11px] font-medium truncate flex-1',
                    layer.visible ? 'text-text-primary' : 'text-text-secondary'
                  )}
                >
                  {layer.label}
                </span>
                {layer.visible ? (
                  <Eye className="w-3 h-3 text-text-secondary shrink-0" />
                ) : (
                  <EyeOff className="w-3 h-3 text-text-muted shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
