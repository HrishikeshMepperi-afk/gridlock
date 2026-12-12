import type maplibregl from 'maplibre-gl';
import type { CityNetwork } from '../../types/simulation';
import type { TrafficFlow } from '../../types/traffic';
import type { SelectedTarget } from '../../store/useProjectStore';
import { getCongestionColor, getThemeColor } from '../../utils/formatters';
import type { MapBasemapStyle } from '../../store/useAppStore';

export const OSM_BASEMAP_LAYER_IDS = [
  'osm-water',
  'osm-waterway',
  'osm-park',
  'osm-building',
  'osm-roads-minor',
  'osm-roads-major',
  'osm-roads-highway',
  'osm-rail',
  'osm-road-labels',
  'osm-place-labels',
] as const;

export function buildRoadsGeoJson(
  network: CityNetwork,
  flows: Record<string, TrafficFlow>,
  selectedTarget: SelectedTarget | null
): GeoJSON.FeatureCollection {
  const freeColor = getThemeColor('--color-flow-free');
  return {
    type: 'FeatureCollection',
    features: network.roads.map((road) => {
      const st = flows[road.id];
      const congestionColor = st ? getCongestionColor(st.congestionLevel) : freeColor;
      const isSelected = selectedTarget?.type === 'road' && selectedTarget.id === road.id;
      return {
        type: 'Feature',
        id: road.id,
        properties: {
          id: road.id,
          name: road.name,
          locality: road.locality,
          roadType: road.roadType,
          congestionColor,
          congestionScore: st?.congestionScore ?? road.baseCongestionScore,
          isClosed: st?.isClosed ?? false,
          hasBusRoute: road.hasBusRoute,
          hasDedicatedBusLane: st?.hasDedicatedBusLane ?? false,
          isSelected,
          lanes: road.lanes,
        },
        geometry: {
          type: 'LineString',
          coordinates: road.coordinates,
        },
      };
    }),
  };
}

export function buildIntersectionsGeoJson(
  network: CityNetwork,
  selectedTarget: SelectedTarget | null
): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: network.intersections.map((node) => {
      const isSelected =
        selectedTarget?.type === 'intersection' && selectedTarget.id === node.id;
      return {
        type: 'Feature',
        id: node.id,
        properties: {
          id: node.id,
          name: node.name,
          hasTrafficSignal: node.hasTrafficSignal,
          tsp: node.signalTiming.transitSignalPriority,
          isSelected,
        },
        geometry: {
          type: 'Point',
          coordinates: node.coordinates,
        },
      };
    }),
  };
}

export function buildContextGeoJson(network: CityNetwork): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: network.contextSegments.map((coords, idx) => ({
      type: 'Feature',
      properties: { id: `ctx-${idx}` },
      geometry: {
        type: 'LineString',
        coordinates: coords,
      },
    })),
  };
}

export function buildWaterGeoJson(network: CityNetwork): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: (network.waterPolygons ?? []).map((ring, idx) => ({
      type: 'Feature',
      properties: { id: `water-${idx}` },
      geometry: {
        type: 'Polygon',
        coordinates: [ring],
      },
    })),
  };
}

export function buildMetroGeoJson(network: CityNetwork): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: (network.metroAlignments ?? []).map((line, idx) => ({
      type: 'Feature',
      properties: { id: `metro-${idx}`, name: line.name, color: line.color },
      geometry: {
        type: 'LineString',
        coordinates: line.coordinates,
      },
    })),
  };
}

export function buildTrafficHeatmapGeoJson(
  network: CityNetwork,
  flows: Record<string, TrafficFlow>
): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature<GeoJSON.Point>[] = [];
  const stepDeg = 0.00045;

  for (const road of network.roads) {
    const st = flows[road.id];
    if (st?.isClosed) continue;
    const score = Math.max(
      0.12,
      Math.min(1, st?.congestionScore ?? road.baseCongestionScore)
    );
    const coords = road.coordinates;
    for (let i = 0; i < coords.length - 1; i++) {
      const [x1, y1] = coords[i];
      const [x2, y2] = coords[i + 1];
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const samples = Math.max(2, Math.min(20, Math.ceil(dist / stepDeg)));
      for (let s = 0; s < samples; s++) {
        const t = s / samples;
        features.push({
          type: 'Feature',
          properties: { weight: score },
          geometry: {
            type: 'Point',
            coordinates: [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t],
          },
        });
      }
    }
    const last = coords[coords.length - 1];
    if (last) {
      features.push({
        type: 'Feature',
        properties: { weight: score },
        geometry: { type: 'Point', coordinates: last },
      });
    }
  }

  for (const node of network.intersections) {
    if (!node.hasTrafficSignal) continue;
    const delayWeight = Math.max(0.25, Math.min(1, node.avgDelaySec / 75));
    features.push({
      type: 'Feature',
      properties: { weight: delayWeight },
      geometry: { type: 'Point', coordinates: node.coordinates },
    });
  }

  return { type: 'FeatureCollection', features };
}

export function createTrafficSignalImageData(tsp: boolean): ImageData | null {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Outer dark circular badge
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.fillStyle = '#09090c';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = tsp ? '#ffffff' : 'rgba(255, 255, 255, 0.78)';
  ctx.stroke();

  // Inner signal housing
  ctx.beginPath();
  ctx.roundRect(22, 11, 20, 42, 6);
  ctx.fillStyle = '#18181b';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.stroke();

  // Red, Amber, Green lights
  const lights: [number, string][] = [
    [19, '#ef4444'],
    [32, '#f59e0b'],
    [45, '#22c55e'],
  ];
  for (const [cy, color] of lights) {
    ctx.beginPath();
    ctx.arc(32, cy, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  return ctx.getImageData(0, 0, size, size);
}

export const EMPTY_FC: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

export interface BasemapPalette {
  showOsm: boolean;
  bgMain: string;
  water: string;
  park: string;
  building: string;
  buildingOutline: string;
  context: string;
  casing: string;
  roadMinor: string;
  roadMajor: string;
  roadHighway: string;
  rail: string;
  roadBase: string;
  roadLabel: string;
  placeLabel: string;
  halo: string;
  metroAccent: string;
  selectedLine: string;
}

export function getBasemapPalette(style: MapBasemapStyle): BasemapPalette {
  switch (style) {
    case 'light-osm':
      return {
        showOsm: true,
        bgMain: '#f4f4f5',
        water: '#cbd5e1',
        park: '#e4e4e7',
        building: '#e5e5e7',
        buildingOutline: '#d4d4d8',
        context: '#d4d4d8',
        casing: '#ffffff',
        roadMinor: '#ffffff',
        roadMajor: '#d4d4d8',
        roadHighway: '#a1a1aa',
        rail: '#a1a1aa',
        roadBase: '#52525b',
        roadLabel: '#3f3f46',
        placeLabel: '#18181b',
        halo: '#ffffff',
        metroAccent: '#18181b',
        selectedLine: '#18181b',
      };
    case 'original-osm':
      return {
        showOsm: true,
        bgMain: '#f2efe9',
        water: '#aad3df',
        park: '#c8facc',
        building: '#d9d0c9',
        buildingOutline: '#c2b8b0',
        context: '#d6d3cd',
        casing: '#ffffff',
        roadMinor: '#ffffff',
        roadMajor: '#fcd6a4',
        roadHighway: '#f29a86',
        rail: '#78716c',
        roadBase: '#475569',
        roadLabel: '#334155',
        placeLabel: '#0f172a',
        halo: '#ffffff',
        metroAccent: '#2563eb',
        selectedLine: '#2563eb',
      };
    case 'tactical-grid':
      return {
        showOsm: false,
        bgMain: getThemeColor('--color-bg-main') || '#000000',
        water: getThemeColor('--color-map-water') || '#0a0a0c',
        park: getThemeColor('--color-map-park') || '#0d0d0f',
        building: getThemeColor('--color-map-building') || '#121214',
        buildingOutline: getThemeColor('--color-map-building-outline') || '#1c1c1f',
        context: getThemeColor('--color-map-context') || '#1c1c1f',
        casing: getThemeColor('--color-map-casing') || '#000000',
        roadMinor: getThemeColor('--color-map-road-minor') || '#17171a',
        roadMajor: getThemeColor('--color-map-road-major') || '#222226',
        roadHighway: getThemeColor('--color-map-road-highway') || '#2e2e33',
        rail: getThemeColor('--color-map-rail') || '#26262a',
        roadBase: getThemeColor('--color-map-road-base') || '#222226',
        roadLabel: getThemeColor('--color-text-muted') || '#737373',
        placeLabel: getThemeColor('--color-text-secondary') || '#a3a3a3',
        halo: getThemeColor('--color-bg-main') || '#000000',
        metroAccent: getThemeColor('--color-accent') || '#ffffff',
        selectedLine: getThemeColor('--color-accent') || '#ffffff',
      };
    case 'dark-osm':
    default:
      return {
        showOsm: true,
        bgMain: getThemeColor('--color-bg-main') || '#000000',
        water: getThemeColor('--color-map-water') || '#0a0a0c',
        park: getThemeColor('--color-map-park') || '#0d0d0f',
        building: getThemeColor('--color-map-building') || '#121214',
        buildingOutline: getThemeColor('--color-map-building-outline') || '#1c1c1f',
        context: getThemeColor('--color-map-context') || '#1c1c1f',
        casing: getThemeColor('--color-map-casing') || '#000000',
        roadMinor: getThemeColor('--color-map-road-minor') || '#17171a',
        roadMajor: getThemeColor('--color-map-road-major') || '#222226',
        roadHighway: getThemeColor('--color-map-road-highway') || '#2e2e33',
        rail: getThemeColor('--color-map-rail') || '#26262a',
        roadBase: getThemeColor('--color-map-road-base') || '#222226',
        roadLabel: getThemeColor('--color-text-muted') || '#737373',
        placeLabel: getThemeColor('--color-text-secondary') || '#a3a3a3',
        halo: getThemeColor('--color-bg-main') || '#000000',
        metroAccent: getThemeColor('--color-accent') || '#ffffff',
        selectedLine: getThemeColor('--color-accent') || '#ffffff',
      };
  }
}

export function applyBasemapPalette(
  map: maplibregl.Map,
  style: MapBasemapStyle
): void {
  const p = getBasemapPalette(style);
  const setPaint = (layerId: string, prop: string, val: unknown) => {
    if (map.getLayer(layerId)) {
      map.setPaintProperty(layerId, prop, val);
    }
  };
  const setVis = (layerId: string, visible: boolean) => {
    if (map.getLayer(layerId)) {
      map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none');
    }
  };

  setPaint('bg-canvas', 'background-color', p.bgMain);
  setPaint('osm-park', 'fill-color', p.park);
  setPaint('osm-water', 'fill-color', p.water);
  setPaint('osm-waterway', 'line-color', p.water);
  setPaint('osm-building', 'fill-color', p.building);
  setPaint('osm-building', 'fill-outline-color', p.buildingOutline);
  setPaint('osm-roads-minor', 'line-color', p.roadMinor);
  setPaint('osm-roads-major', 'line-color', p.roadMajor);
  setPaint('osm-roads-highway', 'line-color', p.roadHighway);
  setPaint('osm-rail', 'line-color', p.rail);
  setPaint('osm-road-labels', 'text-color', p.roadLabel);
  setPaint('osm-road-labels', 'text-halo-color', p.halo);
  setPaint('osm-place-labels', 'text-color', p.placeLabel);
  setPaint('osm-place-labels', 'text-halo-color', p.halo);
  setPaint('water-fill', 'fill-color', p.water);
  setPaint('context-roads', 'line-color', p.context);
  setPaint('metro-corridors', 'line-color', p.metroAccent);
  setPaint('road-casing', 'line-color', p.casing);
  setPaint('road-base', 'line-color', p.roadBase);
  setPaint('road-bus-routes', 'line-color', p.metroAccent);
  setPaint('road-selected-glow', 'line-color', p.selectedLine);
  setPaint('road-selected-line', 'line-color', p.selectedLine);

  for (const id of OSM_BASEMAP_LAYER_IDS) {
    setVis(id, p.showOsm);
  }
  setVis('water-fill', !p.showOsm);
  setVis('context-roads', !p.showOsm);
}

export function buildDarkMapStyle(params: {
  basemapStyle: MapBasemapStyle;
  waterGeoJson: GeoJSON.FeatureCollection;
  contextGeoJson: GeoJSON.FeatureCollection;
  metroGeoJson: GeoJSON.FeatureCollection;
  roadsGeoJson: GeoJSON.FeatureCollection;
  trafficHeatmapGeoJson: GeoJSON.FeatureCollection;
  intersectionsGeoJson: GeoJSON.FeatureCollection;
}): maplibregl.StyleSpecification {
  const {
    basemapStyle,
    waterGeoJson,
    contextGeoJson,
    metroGeoJson,
    roadsGeoJson,
    trafficHeatmapGeoJson,
    intersectionsGeoJson,
  } = params;

  const p = getBasemapPalette(basemapStyle);
  const osmVis = p.showOsm ? 'visible' : 'none';
  const gridVis = !p.showOsm ? 'visible' : 'none';

  const bgMain = p.bgMain;
  const mapWater = p.water;
  const mapPark = p.park;
  const mapBuilding = p.building;
  const mapBuildingOutline = p.buildingOutline;
  const mapContext = p.context;
  const mapCasing = p.casing;
  const mapRoadMinor = p.roadMinor;
  const mapRoadMajor = p.roadMajor;
  const mapRoadHighway = p.roadHighway;
  const mapRail = p.rail;
  const mapRoadBase = p.roadBase;
  const accent = p.metroAccent;
  const flowCongested = getThemeColor('--color-flow-congested');
  const textPrimary = getThemeColor('--color-text-primary');
  const textSecondary = p.placeLabel;
  const textMuted = p.roadLabel;

  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
      },
      water: { type: 'geojson', data: waterGeoJson },
      context: { type: 'geojson', data: contextGeoJson },
      metro: { type: 'geojson', data: metroGeoJson },
      roads: { type: 'geojson', data: roadsGeoJson },
      'traffic-heatmap': { type: 'geojson', data: trafficHeatmapGeoJson },
      intersections: { type: 'geojson', data: intersectionsGeoJson },
      'road-draw-line': { type: 'geojson', data: EMPTY_FC },
      'road-draw-anchors': { type: 'geojson', data: EMPTY_FC },
      'road-draw-bends': { type: 'geojson', data: EMPTY_FC },
    },
    layers: [
      {
        id: 'bg-canvas',
        type: 'background',
        paint: { 'background-color': bgMain },
      },
      {
        id: 'osm-park',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'park',
        layout: { visibility: osmVis },
        paint: {
          'fill-color': mapPark,
          'fill-opacity': 0.85,
        },
      },
      {
        id: 'osm-water',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        layout: { visibility: osmVis },
        paint: {
          'fill-color': mapWater,
        },
      },
      {
        id: 'osm-waterway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        layout: { visibility: osmVis },
        paint: {
          'line-color': mapWater,
          'line-width': 1.5,
        },
      },
      {
        id: 'osm-building',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 13,
        layout: { visibility: osmVis },
        paint: {
          'fill-color': mapBuilding,
          'fill-outline-color': mapBuildingOutline,
          'fill-opacity': 0.8,
        },
      },
      {
        id: 'osm-roads-minor',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 12,
        filter: ['in', 'class', 'minor', 'service', 'track', 'path'],
        layout: { visibility: osmVis, 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': mapRoadMinor,
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 16, 2.2],
        },
      },
      {
        id: 'osm-roads-major',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['in', 'class', 'tertiary', 'secondary', 'primary'],
        layout: { visibility: osmVis, 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': mapRoadMajor,
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.8, 15, 3.6],
        },
      },
      {
        id: 'osm-roads-highway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['in', 'class', 'motorway', 'trunk'],
        layout: { visibility: osmVis, 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': mapRoadHighway,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.2, 15, 4.8],
        },
      },
      {
        id: 'osm-rail',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', 'class', 'rail'],
        layout: { visibility: osmVis },
        paint: {
          'line-color': mapRail,
          'line-width': 1.2,
          'line-dasharray': [3, 3],
        },
      },
      {
        id: 'osm-road-labels',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'transportation_name',
        minzoom: 13,
        layout: {
          visibility: osmVis,
          'symbol-placement': 'line',
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': 10,
          'text-max-angle': 30,
        },
        paint: {
          'text-color': textMuted,
          'text-halo-color': p.halo,
          'text-halo-width': 1.4,
        },
      },
      {
        id: 'osm-place-labels',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        filter: ['in', 'class', 'city', 'town', 'suburb', 'neighbourhood', 'quarter'],
        layout: {
          visibility: osmVis,
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 10, 11, 14, 13],
          'text-letter-spacing': 0.04,
        },
        paint: {
          'text-color': textSecondary,
          'text-halo-color': p.halo,
          'text-halo-width': 1.8,
        },
      },
      // --- Tactical Offline Context Layers (shown when basemapStyle === 'tactical-grid') ---
      {
        id: 'water-fill',
        type: 'fill',
        source: 'water',
        layout: { visibility: gridVis },
        paint: {
          'fill-color': mapWater,
          'fill-opacity': 0.65,
        },
      },
      {
        id: 'context-roads',
        type: 'line',
        source: 'context',
        layout: { visibility: gridVis },
        paint: {
          'line-color': mapContext,
          'line-width': 1.4,
          'line-opacity': 0.72,
        },
      },
      // --- Gridlock Simulation & Traffic Overlays ---
      {
        id: 'metro-corridors',
        type: 'line',
        source: 'metro',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': accent,
          'line-width': 2.2,
          'line-dasharray': [4, 3],
          'line-offset': -5,
          'line-opacity': 0.78,
        },
      },
      {
        id: 'road-casing',
        type: 'line',
        source: 'roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': mapCasing,
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 5, 15, 10],
          'line-opacity': 0.92,
        },
      },
      {
        id: 'road-base',
        type: 'line',
        source: 'roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': mapRoadBase,
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 2.5, 15, 5],
        },
      },
      {
        id: 'traffic-heatmap',
        type: 'heatmap',
        source: 'traffic-heatmap',
        paint: {
          'heatmap-weight': ['interpolate', ['linear'], ['get', 'weight'], 0, 0.1, 1, 1],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 10, 0.65, 14, 1.05, 17, 1.4],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 10, 12, 13, 20, 16, 32],
          'heatmap-opacity': 0.85,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(0, 0, 0, 0)',
            0.18,
            'rgba(34, 197, 94, 0.34)',
            0.42,
            'rgba(234, 179, 8, 0.58)',
            0.68,
            'rgba(249, 115, 22, 0.78)',
            0.88,
            'rgba(239, 68, 68, 0.92)',
            1.0,
            'rgba(255, 255, 255, 0.95)',
          ],
        },
      },
      {
        id: 'road-bus-routes',
        type: 'line',
        source: 'roads',
        filter: [
          'any',
          ['==', ['get', 'hasBusRoute'], true],
          ['==', ['get', 'hasDedicatedBusLane'], true],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': accent,
          'line-width': ['case', ['==', ['get', 'hasDedicatedBusLane'], true], 3.4, 1.8],
          'line-offset': 4.5,
          'line-opacity': ['case', ['==', ['get', 'hasDedicatedBusLane'], true], 0.95, 0.65],
        },
      },
      {
        id: 'road-closures',
        type: 'line',
        source: 'roads',
        filter: ['==', ['get', 'isClosed'], true],
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: {
          'line-color': flowCongested,
          'line-width': 5.5,
          'line-dasharray': [2, 1.5],
          'line-opacity': 0.95,
        },
      },
      {
        id: 'road-selected-glow',
        type: 'line',
        source: 'roads',
        filter: ['==', ['get', 'isSelected'], true],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': accent,
          'line-width': 13,
          'line-blur': 4,
          'line-opacity': 0.48,
        },
      },
      {
        id: 'road-selected-line',
        type: 'line',
        source: 'roads',
        filter: ['==', ['get', 'isSelected'], true],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': accent,
          'line-width': 3.5,
        },
      },
      {
        id: 'road-hit-target',
        type: 'line',
        source: 'roads',
        paint: {
          'line-color': textPrimary,
          'line-opacity': 0,
          'line-width': 20,
        },
      },
      {
        id: 'intersections-ring',
        type: 'circle',
        source: 'intersections',
        paint: {
          'circle-radius': ['case', ['==', ['get', 'isSelected'], true], 18, 14],
          'circle-color': textPrimary,
          'circle-opacity': ['case', ['==', ['get', 'isSelected'], true], 0.22, 0],
          'circle-stroke-width': ['case', ['==', ['get', 'isSelected'], true], 2, 0],
          'circle-stroke-color': textPrimary,
        },
      },
      {
        id: 'intersections-signal-icon',
        type: 'symbol',
        source: 'intersections',
        layout: {
          'icon-image': [
            'case',
            ['==', ['get', 'tsp'], true],
            'traffic-signal-tsp',
            'traffic-signal',
          ],
          'icon-size': ['case', ['==', ['get', 'isSelected'], true], 1.15, 0.92],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      },
      {
        id: 'road-draw-glow',
        type: 'line',
        source: 'road-draw-line',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': 10,
          'line-blur': 4,
          'line-opacity': 0.28,
        },
      },
      {
        id: 'road-draw-stroke',
        type: 'line',
        source: 'road-draw-line',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': 3.5,
          'line-dasharray': [2, 1.5],
        },
      },
      {
        id: 'road-draw-bends',
        type: 'circle',
        source: 'road-draw-bends',
        paint: {
          'circle-radius': 6,
          'circle-color': '#09090c',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#f59e0b',
        },
      },
      {
        id: 'road-draw-anchors',
        type: 'circle',
        source: 'road-draw-anchors',
        paint: {
          'circle-radius': 7.5,
          'circle-color': '#ffffff',
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#09090c',
        },
      },
    ],
  };
}
