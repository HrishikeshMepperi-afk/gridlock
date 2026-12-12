import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, MapPin, Plus, Search } from 'lucide-react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { CITY_NETWORKS } from '../../data/cities';
import {
  INDIAN_CITIES_CATALOG,
  buildDynamicIndianCityNetwork,
  slugifyIndianCityId,
  type IndianCityEntry,
} from '../../data/indianCitiesCatalog';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    state_district?: string;
    state?: string;
  };
}

export const CreateProjectModal: React.FC = () => {
  const open = useAppStore((s) => s.createModalOpen);
  const setOpen = useAppStore((s) => s.setCreateModalOpen);
  const setActivePage = useAppStore((s) => s.setActivePage);

  const customNetworks = useProjectStore((s) => s.customNetworks);
  const registerCityNetwork = useProjectStore((s) => s.registerCityNetwork);
  const createProject = useProjectStore((s) => s.createProject);

  const [name, setName] = useState('');
  const [cityQuery, setCityQuery] = useState('');
  const [remoteCities, setRemoteCities] = useState<IndianCityEntry[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [selectedCity, setSelectedCity] = useState<IndianCityEntry>(
    INDIAN_CITIES_CATALOG[0]
  );
  const [authority, setAuthority] = useState('');
  const [scenarioName, setScenarioName] = useState('Scenario A: Proposed Intervention');
  const [description, setDescription] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([
    'Bus Priority',
    'Junction Redesign',
  ]);

  const presetTags = [
    'Bus Priority',
    'Footpath Upgrade',
    'Pedestrian Zone',
    'Signal Retiming',
    'Junction Redesign',
  ];

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  // Query Nominatim (India-only) when typing a city name not already matched well locally
  useEffect(() => {
    const q = cityQuery.trim();
    if (!open || q.length < 2) {
      setRemoteCities([]);
      setSearchingRemote(false);
      return;
    }

    const lower = q.toLowerCase();
    const localExact = INDIAN_CITIES_CATALOG.some(
      (c) => c.cityName.toLowerCase() === lower
    );
    if (localExact) {
      setRemoteCities([]);
      setSearchingRemote(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchingRemote(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?countrycodes=in&format=json&limit=5&addressdetails=1&q=${encodeURIComponent(q)}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error('Geocoder unavailable');
        const rows = (await res.json()) as NominatimResult[];
        const mapped: IndianCityEntry[] = [];
        for (const r of rows) {
          const lat = Number(r.lat);
          const lon = Number(r.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          const cityName =
            r.address?.city ??
            r.address?.town ??
            r.address?.village ??
            r.address?.state_district ??
            r.display_name.split(',')[0].trim();
          const state = r.address?.state ?? 'India';
          const cityId = slugifyIndianCityId(cityName, state);
          if (!mapped.some((m) => m.cityId === cityId)) {
            mapped.push({
              cityId,
              cityName,
              state,
              authorityLabel: `${cityName} Municipal Corp · Traffic Police`,
              center: [lon, lat],
            });
          }
        }
        setRemoteCities(mapped);
      } catch {
        // Gracefully fall back to built-in catalog when offline/blocked
        setRemoteCities([]);
      } finally {
        setSearchingRemote(false);
      }
    }, 420);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [cityQuery, open]);

  const visibleCities = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    const localMatches = q
      ? INDIAN_CITIES_CATALOG.filter(
          (c) =>
            c.cityName.toLowerCase().includes(q) ||
            c.state.toLowerCase().includes(q) ||
            c.authorityLabel.toLowerCase().includes(q)
        )
      : INDIAN_CITIES_CATALOG.slice(0, 6);

    const seen = new Set(localMatches.map((c) => c.cityId));
    const merged = [...localMatches];
    for (const rc of remoteCities) {
      if (!seen.has(rc.cityId)) {
        seen.add(rc.cityId);
        merged.push(rc);
      }
    }

    if (!merged.some((c) => c.cityId === selectedCity.cityId) && !q) {
      merged.unshift(selectedCity);
    }

    return merged.slice(0, 9);
  }, [cityQuery, remoteCities, selectedCity]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (!CITY_NETWORKS[selectedCity.cityId] && !customNetworks[selectedCity.cityId]) {
      registerCityNetwork(buildDynamicIndianCityNetwork(selectedCity));
    }

    createProject({
      name,
      cityId: selectedCity.cityId,
      authority: authority || selectedCity.authorityLabel,
      description,
      scenarioName,
      tags: selectedTags,
    });

    setName('');
    setCityQuery('');
    setAuthority('');
    setDescription('');
    setOpen(false);
    setActivePage('interventions');
  };

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title="Create Planning Project"
      subtitle="Search any Indian city and configure a baseline scenario."
      maxWidthClass="max-w-lg"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSubmit}
            disabled={!name.trim()}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Create Project
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-card">
          <div>
            <label className="block text-xs font-medium text-text-primary mb-1.5">
              Project Name <span className="text-text-secondary">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., MG Road Bus Priority"
              className="w-full h-9 px-3 bg-bg-main border border-border-subtle rounded-control text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-primary mb-1.5">
              Authority
            </label>
            <input
              type="text"
              value={authority}
              onChange={(e) => setAuthority(e.target.value)}
              placeholder={selectedCity.authorityLabel}
              className="w-full h-9 px-3 bg-bg-main border border-border-subtle rounded-control text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-medium text-text-primary">
              City in India
            </label>
            <span className="text-[11px] text-text-muted">
              Selected: <strong className="text-text-primary">{selectedCity.cityName}</strong>
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-2.5" />
            <input
              type="text"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Search any city in India (e.g., Kochi, Jaipur, Ahmedabad)..."
              className="w-full h-9 pl-8 pr-8 bg-bg-main border border-border-subtle rounded-control text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-white"
            />
            {searchingRemote && (
              <Loader2 className="w-3.5 h-3.5 text-text-secondary animate-spin absolute right-3 top-2.5" />
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-gap max-h-48 overflow-y-auto pr-0.5">
            {visibleCities.map((city) => {
              const active = city.cityId === selectedCity.cityId;
              return (
                <button
                  key={city.cityId}
                  type="button"
                  onClick={() => setSelectedCity(city)}
                  className={`p-2.5 rounded-control border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-white/12 border-white text-text-primary'
                      : 'bg-bg-main border-border-subtle text-text-secondary hover:border-border-strong'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <MapPin
                      className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-text-primary' : 'text-text-muted'}`}
                    />
                    <span className="text-xs font-medium text-text-primary truncate">
                      {city.cityName}
                    </span>
                  </div>
                  <div className="text-[11px] text-text-secondary mt-1 truncate">
                    {city.state}
                  </div>
                </button>
              );
            })}
            {visibleCities.length === 0 && !searchingRemote && (
              <div className="col-span-full py-4 text-center text-xs text-text-muted border border-dashed border-border-subtle rounded-control">
                No matching Indian cities found. Try another city name.
              </div>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-text-primary mb-1.5">
            Scenario Name
          </label>
          <input
            type="text"
            value={scenarioName}
            onChange={(e) => setScenarioName(e.target.value)}
            className="w-full h-9 px-3 bg-bg-main border border-border-subtle rounded-control text-xs text-text-primary focus:outline-none focus:border-accent"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-text-primary mb-1.5">
            Scope
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the corridor objective..."
            className="w-full p-2.5 bg-bg-main border border-border-subtle rounded-control text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-accent resize-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {presetTags.map((tag) => {
            const active = selectedTags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className={`px-2.5 py-1 rounded-control text-[11px] border transition-colors cursor-pointer ${
                  active
                    ? 'bg-white/15 border-border-strong text-text-primary'
                    : 'bg-bg-main border-border-subtle text-text-secondary hover:text-text-primary'
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </form>
    </Modal>
  );
};
