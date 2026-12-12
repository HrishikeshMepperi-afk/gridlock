import React from 'react';
import { useAppStore } from '../store/useAppStore';

export const Settings: React.FC = () => {
  const basemapStyle = useAppStore((s) => s.basemapStyle);
  const setBasemapStyle = useAppStore((s) => s.setBasemapStyle);

  return (
    <div>
      <section className="px-4 py-4 border-b border-border-subtle space-y-3">
        <h3 className="font-heading text-xs font-semibold text-text-primary">Basemap Style</h3>
        <div className="grid grid-cols-2 gap-gap">
          {(
            [
              { id: 'dark-osm', label: 'Dark OSM' },
              { id: 'light-osm', label: 'Light OSM' },
              { id: 'original-osm', label: 'Original OSM' },
              { id: 'tactical-grid', label: 'Tactical Grid' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setBasemapStyle(opt.id)}
              className={`px-3 py-2 rounded-control text-xs border transition-colors cursor-pointer ${
                basemapStyle === opt.id
                  ? 'bg-white text-black border-white font-medium'
                  : 'bg-bg-main/70 border-border-subtle text-text-secondary hover:text-text-primary'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      <section className="px-4 py-4 space-y-3">
        <h3 className="font-heading text-xs font-semibold text-text-primary">Measurement Units</h3>
        <div className="flex flex-wrap gap-1.5 text-[11px] text-text-secondary">
          <span className="px-2.5 py-1 rounded-control bg-white/[0.04]">
            km / m / km/h
          </span>
          <span className="px-2.5 py-1 rounded-control bg-white/[0.04]">
            PCU/hr
          </span>
          <span className="px-2.5 py-1 rounded-control bg-white/[0.04]">
            INR (₹)
          </span>
        </div>
      </section>
    </div>
  );
};
