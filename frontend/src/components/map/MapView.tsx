import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import maplibregl from 'maplibre-gl';
import { MapboxOverlay } from '@deck.gl/mapbox';
import type { CityNetwork, ScenarioViewMode } from '../../types/simulation';
import type { MapLayer, MapLayerId, TrafficFlow } from '../../types/traffic';
import type { SelectedTarget } from '../../store/useProjectStore';
import { useProjectStore } from '../../store/useProjectStore';
import { useAppStore } from '../../store/useAppStore';
import type { MapControlActions } from './MapControls';
import { FallbackSvgMap } from './FallbackSvgMap';
import {
  EMPTY_FC,
  applyBasemapPalette,
  buildContextGeoJson,
  buildDarkMapStyle,
  buildIntersectionsGeoJson,
  buildMetroGeoJson,
  buildRoadsGeoJson,
  buildTrafficHeatmapGeoJson,
  buildWaterGeoJson,
  createTrafficSignalImageData,
} from './mapStyleBuilder';
import { buildTrafficFlowLayer } from './deckLayers';
import {
  buildCurvedRoadCoordinates,
  getSegmentMidpoints,
} from '../../utils/roadCurve';

interface MapViewProps {
  network: CityNetwork;
  roadStates: Record<string, TrafficFlow>;
  layers: MapLayer[];
  selectedTarget: SelectedTarget | null;
  onSelectTarget: (target: SelectedTarget) => void;
  viewMode: ScenarioViewMode;
  isSimulating?: boolean;
  onControlsReady?: (actions: MapControlActions) => void;
}

function isWebGLSupported(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

export const MapView: React.FC<MapViewProps> = ({
  network,
  roadStates,
  layers,
  selectedTarget,
  onSelectTarget,
  isSimulating = false,
  onControlsReady,
}) => {
  const basemapStyle = useAppStore((s) => s.basemapStyle);
  const roadDraw = useProjectStore((s) => s.roadDraw);
  const addRoadAnchor = useProjectStore((s) => s.addRoadAnchor);
  const updateRoadAnchor = useProjectStore((s) => s.updateRoadAnchor);
  const updateRoadBendMidpoint = useProjectStore((s) => s.updateRoadBendMidpoint);
  const undoRoadAnchor = useProjectStore((s) => s.undoRoadAnchor);
  const cancelRoadDraw = useProjectStore((s) => s.cancelRoadDraw);
  const commitCustomRoad = useProjectStore((s) => s.commitCustomRoad);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const mapLoadedRef = useRef(false);
  const roadDrawActiveRef = useRef(roadDraw.active);
  roadDrawActiveRef.current = roadDraw.active;
  const dragHandleRef = useRef<{ kind: 'anchor' | 'bend'; index: number } | null>(null);
  const suppressNextClickRef = useRef(false);

  const [useFallback, setUseFallback] = useState<boolean>(() => !isWebGLSupported());
  const [zoom, setZoom] = useState<number>(network.zoom);
  const [is3D, setIs3D] = useState<boolean>(network.pitch > 0);

  const layerVisible = useMemo(() => {
    const map: Record<MapLayerId, boolean> = {
      roadNetwork: true,
      trafficCongestion: true,
      busRoutes: true,
      metroCorridors: true,
      trafficSignals: true,
      roadClosures: true,
      flowParticles: true,
    };
    for (const l of layers) {
      map[l.id] = l.visible;
    }
    return map;
  }, [layers]);

  const roadsGeoJson = useMemo(
    () => buildRoadsGeoJson(network, roadStates, selectedTarget),
    [network, roadStates, selectedTarget]
  );
  const trafficHeatmapGeoJson = useMemo(
    () => buildTrafficHeatmapGeoJson(network, roadStates),
    [network, roadStates]
  );
  const intersectionsGeoJson = useMemo(
    () => buildIntersectionsGeoJson(network, selectedTarget),
    [network, selectedTarget]
  );
  const contextGeoJson = useMemo(() => buildContextGeoJson(network), [network]);
  const waterGeoJson = useMemo(() => buildWaterGeoJson(network), [network]);
  const metroGeoJson = useMemo(() => buildMetroGeoJson(network), [network]);

  const onSelectTargetRef = useRef(onSelectTarget);
  onSelectTargetRef.current = onSelectTarget;

  useEffect(() => {
    if (useFallback || !containerRef.current) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        center: network.center,
        zoom: network.zoom,
        pitch: network.pitch,
        bearing: network.bearing,
        attributionControl: false,
        style: buildDarkMapStyle({
          basemapStyle,
          waterGeoJson,
          contextGeoJson,
          metroGeoJson,
          roadsGeoJson,
          trafficHeatmapGeoJson,
          intersectionsGeoJson,
        }),
      });
    } catch {
      setUseFallback(true);
      return;
    }

    mapRef.current = map;
    const overlay = new MapboxOverlay({ interleaved: false, layers: [] });
    overlayRef.current = overlay;

    const registerSignalIcons = () => {
      if (!map.hasImage('traffic-signal')) {
        const img = createTrafficSignalImageData(false);
        if (img) map.addImage('traffic-signal', img, { pixelRatio: 2 });
      }
      if (!map.hasImage('traffic-signal-tsp')) {
        const imgTsp = createTrafficSignalImageData(true);
        if (imgTsp) map.addImage('traffic-signal-tsp', imgTsp, { pixelRatio: 2 });
      }
    };

    map.on('style.load', registerSignalIcons);
    map.on('styleimagemissing', (e) => {
      if (e.id === 'traffic-signal' || e.id === 'traffic-signal-tsp') {
        registerSignalIcons();
      }
    });

    map.on('load', () => {
      registerSignalIcons();
      mapLoadedRef.current = true;
      try {
        map.addControl(overlay as unknown as maplibregl.IControl);
      } catch {
        // Optional deck.gl layer overlay
      }
    });

    map.on('move', () => {
      setZoom(map.getZoom());
    });

    const handleIntersectionClick = (e: maplibregl.MapLayerMouseEvent) => {
      if (roadDrawActiveRef.current) return;
      const id = e.features?.[0]?.properties?.id;
      if (id) onSelectTargetRef.current({ type: 'intersection', id: String(id) });
    };

    map.on('click', 'intersections-ring', handleIntersectionClick);
    map.on('click', 'intersections-signal-icon', handleIntersectionClick);

    map.on('click', 'road-hit-target', (e) => {
      if (roadDrawActiveRef.current) return;
      const hits = map.queryRenderedFeatures(e.point, {
        layers: ['intersections-ring', 'intersections-signal-icon'],
      });
      if (hits.length > 0) return;
      const id = e.features?.[0]?.properties?.id;
      if (id) onSelectTargetRef.current({ type: 'road', id: String(id) });
    });

    // Manual Curved Road Drawing interactions
    map.on('mousedown', (e) => {
      if (!roadDrawActiveRef.current) return;
      const anchorHits = map.queryRenderedFeatures(e.point, {
        layers: ['road-draw-anchors'],
      });
      if (anchorHits.length > 0) {
        const idx = Number(anchorHits[0].properties?.index);
        if (Number.isFinite(idx)) {
          e.preventDefault();
          dragHandleRef.current = { kind: 'anchor', index: idx };
          suppressNextClickRef.current = true;
          map.dragPan.disable();
          map.getCanvas().style.cursor = 'grabbing';
          return;
        }
      }

      const bendHits = map.queryRenderedFeatures(e.point, {
        layers: ['road-draw-bends'],
      });
      if (bendHits.length > 0) {
        const idx = Number(bendHits[0].properties?.index);
        if (Number.isFinite(idx)) {
          e.preventDefault();
          dragHandleRef.current = { kind: 'bend', index: idx };
          suppressNextClickRef.current = true;
          map.dragPan.disable();
          map.getCanvas().style.cursor = 'grabbing';
        }
      }
    });

    map.on('mousemove', (e) => {
      if (!roadDrawActiveRef.current) return;
      const drag = dragHandleRef.current;
      if (drag) {
        const coord: [number, number] = [e.lngLat.lng, e.lngLat.lat];
        if (drag.kind === 'anchor') {
          updateRoadAnchor(drag.index, coord);
        } else {
          updateRoadBendMidpoint(drag.index, coord);
        }
        return;
      }

      const handleHits = map.queryRenderedFeatures(e.point, {
        layers: ['road-draw-anchors', 'road-draw-bends'],
      });
      map.getCanvas().style.cursor = handleHits.length > 0 ? 'grab' : 'crosshair';
    });

    const stopDrag = () => {
      if (dragHandleRef.current) {
        dragHandleRef.current = null;
        map.dragPan.enable();
        map.getCanvas().style.cursor = roadDrawActiveRef.current ? 'crosshair' : '';
      }
    };

    map.on('mouseup', stopDrag);
    map.on('click', (e) => {
      if (!roadDrawActiveRef.current) return;
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      const handleHits = map.queryRenderedFeatures(e.point, {
        layers: ['road-draw-anchors', 'road-draw-bends'],
      });
      if (handleHits.length > 0) return;
      addRoadAnchor([e.lngLat.lng, e.lngLat.lat]);
    });

    const handleEnter = () => {
      if (!roadDrawActiveRef.current) {
        map.getCanvas().style.cursor = 'pointer';
      }
    };
    const handleLeave = () => {
      if (!roadDrawActiveRef.current) {
        map.getCanvas().style.cursor = '';
      }
    };

    map.on('mouseenter', 'road-hit-target', handleEnter);
    map.on('mouseleave', 'road-hit-target', handleLeave);
    map.on('mouseenter', 'intersections-ring', handleEnter);
    map.on('mouseleave', 'intersections-ring', handleLeave);
    map.on('mouseenter', 'intersections-signal-icon', handleEnter);
    map.on('mouseleave', 'intersections-signal-icon', handleLeave);

    map.on('error', (err) => {
      const msg = String(err?.error?.message ?? '');
      if (msg.toLowerCase().includes('webgl')) {
        setUseFallback(true);
      }
    });

    return () => {
      mapLoadedRef.current = false;
      overlayRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [network.cityId, useFallback]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;

    (map.getSource('roads') as maplibregl.GeoJSONSource | undefined)?.setData(roadsGeoJson);
    (map.getSource('traffic-heatmap') as maplibregl.GeoJSONSource | undefined)?.setData(
      trafficHeatmapGeoJson
    );
    (map.getSource('intersections') as maplibregl.GeoJSONSource | undefined)?.setData(
      intersectionsGeoJson
    );

    const setVis = (id: string, visible: boolean) => {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
      }
    };

    setVis('road-casing', layerVisible.roadNetwork);
    setVis('road-base', layerVisible.roadNetwork);
    setVis('traffic-heatmap', layerVisible.trafficCongestion && layerVisible.roadNetwork);
    setVis('road-bus-routes', layerVisible.busRoutes);
    setVis('metro-corridors', layerVisible.metroCorridors);
    setVis('road-closures', layerVisible.roadClosures);
    setVis('intersections-ring', layerVisible.trafficSignals);
    setVis('intersections-signal-icon', layerVisible.trafficSignals);

    applyBasemapPalette(map, basemapStyle);
  }, [roadsGeoJson, trafficHeatmapGeoJson, intersectionsGeoJson, layerVisible, basemapStyle]);

  // Sync interactive curved road drawing preview & handles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;

    const lineSrc = map.getSource('road-draw-line') as maplibregl.GeoJSONSource | undefined;
    const anchorSrc = map.getSource('road-draw-anchors') as maplibregl.GeoJSONSource | undefined;
    const bendSrc = map.getSource('road-draw-bends') as maplibregl.GeoJSONSource | undefined;

    if (!roadDraw.active) {
      lineSrc?.setData(EMPTY_FC);
      anchorSrc?.setData(EMPTY_FC);
      bendSrc?.setData(EMPTY_FC);
      map.getCanvas().style.cursor = '';
      return;
    }

    map.getCanvas().style.cursor = 'crosshair';

    const curved = buildCurvedRoadCoordinates(
      roadDraw.anchors,
      roadDraw.bendMidpoints,
      roadDraw.smoothness
    );

    lineSrc?.setData(
      curved.length >= 2
        ? {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: {},
                geometry: { type: 'LineString', coordinates: curved },
              },
            ],
          }
        : EMPTY_FC
    );

    anchorSrc?.setData({
      type: 'FeatureCollection',
      features: roadDraw.anchors.map((coord, idx) => ({
        type: 'Feature',
        properties: { index: idx },
        geometry: { type: 'Point', coordinates: coord },
      })),
    });

    const mids = getSegmentMidpoints(
      roadDraw.anchors,
      roadDraw.bendMidpoints,
      roadDraw.smoothness
    );
    bendSrc?.setData({
      type: 'FeatureCollection',
      features: mids.map((coord, idx) => ({
        type: 'Feature',
        properties: { index: idx },
        geometry: { type: 'Point', coordinates: coord },
      })),
    });
  }, [roadDraw]);

  useEffect(() => {
    if (useFallback) return;

    if (!layerVisible.flowParticles || !layerVisible.roadNetwork) {
      overlayRef.current?.setProps({ layers: [] });
      return;
    }

    let rafId = 0;
    let tick = 0;
    let lastFrameTime = 0;

    const renderFrame = (now: number) => {
      if (document.visibilityState === 'visible' && now - lastFrameTime >= 32) {
        lastFrameTime = now;
        const overlay = overlayRef.current;
        if (overlay && mapLoadedRef.current) {
          tick += isSimulating ? 0.018 : 0.008;
          overlay.setProps({
            layers: [buildTrafficFlowLayer(network, roadStates, tick)],
          });
        }
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    network,
    roadStates,
    layerVisible.flowParticles,
    layerVisible.roadNetwork,
    isSimulating,
    useFallback,
  ]);

  const handleZoomIn = useCallback(() => {
    if (mapRef.current) mapRef.current.zoomIn({ duration: 220 });
    else setZoom((z) => Math.min(18, z + 0.6));
  }, []);

  const handleZoomOut = useCallback(() => {
    if (mapRef.current) mapRef.current.zoomOut({ duration: 220 });
    else setZoom((z) => Math.max(11, z - 0.6));
  }, []);

  const handleFitNetwork = useCallback(() => {
    if (mapRef.current) {
      mapRef.current.flyTo({
        center: network.center,
        zoom: network.zoom,
        pitch: is3D ? network.pitch : 0,
        bearing: network.bearing,
        duration: 500,
      });
    } else {
      setZoom(network.zoom);
    }
  }, [network, is3D]);

  const handleToggle3D = useCallback(() => {
    setIs3D((prev) => {
      const next = !prev;
      mapRef.current?.easeTo({ pitch: next ? 30 : 0, duration: 350 });
      return next;
    });
  }, []);

  useEffect(() => {
    onControlsReady?.({
      zoomIn: handleZoomIn,
      zoomOut: handleZoomOut,
      fitNetwork: handleFitNetwork,
      toggle3D: handleToggle3D,
      is3D,
      isFallback: useFallback,
    });
  }, [onControlsReady, handleZoomIn, handleZoomOut, handleFitNetwork, handleToggle3D, is3D, useFallback]);

  return (
    <div className="relative w-full h-full bg-bg-main overflow-hidden select-none">
      {useFallback ? (
        <FallbackSvgMap
          network={network}
          roadStates={roadStates}
          layerVisible={layerVisible}
          selectedTarget={selectedTarget}
          onSelectTarget={onSelectTarget}
          zoom={zoom}
        />
      ) : (
        <div ref={containerRef} className="w-full h-full" />
      )}

      {roadDraw.active && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-30 glass-panel px-3.5 py-2 flex items-center gap-3 shadow-2xl">
          <span className="text-xs text-text-primary">
            Click map to place points · Drag white points or amber handles to curve bends
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={undoRoadAnchor}
              disabled={roadDraw.anchors.length === 0}
              className="px-2 py-1 rounded-control text-[11px] bg-bg-elevated border border-border-subtle text-text-secondary hover:text-text-primary disabled:opacity-40 cursor-pointer"
            >
              Undo
            </button>
            <button
              type="button"
              onClick={cancelRoadDraw}
              className="px-2 py-1 rounded-control text-[11px] bg-bg-elevated border border-border-subtle text-text-secondary hover:text-text-primary cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => commitCustomRoad()}
              disabled={roadDraw.anchors.length < 2}
              className="px-2.5 py-1 rounded-control text-[11px] font-medium bg-white text-black hover:bg-neutral-200 disabled:opacity-40 cursor-pointer"
            >
              Add &amp; Simulate
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
