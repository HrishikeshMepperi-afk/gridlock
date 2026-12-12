import React from 'react';
import type { CityNetwork } from '../../types/simulation';
import type { MapLayerId, TrafficFlow } from '../../types/traffic';
import type { SelectedTarget } from '../../store/useProjectStore';
import { useAppStore } from '../../store/useAppStore';
import { getCongestionColor, getThemeColor } from '../../utils/formatters';
import { getBasemapPalette } from './mapStyleBuilder';

interface FallbackSvgMapProps {
  network: CityNetwork;
  roadStates: Record<string, TrafficFlow>;
  layerVisible: Record<MapLayerId, boolean>;
  selectedTarget: SelectedTarget | null;
  onSelectTarget: (target: SelectedTarget) => void;
  zoom: number;
}

export const FallbackSvgMap: React.FC<FallbackSvgMapProps> = ({
  network,
  roadStates,
  layerVisible,
  selectedTarget,
  onSelectTarget,
  zoom,
}) => {
  const [minLng, minLat] = network.bounds[0];
  const [maxLng, maxLat] = network.bounds[1];
  const width = 1000;
  const height = 700;
  const pad = 55;

  const project = ([lng, lat]: [number, number]): [number, number] => {
    const x =
      pad + ((lng - minLng) / Math.max(0.0001, maxLng - minLng)) * (width - pad * 2);
    const y =
      height -
      pad -
      ((lat - minLat) / Math.max(0.0001, maxLat - minLat)) * (height - pad * 2);
    return [x, y];
  };

  const toPath = (coords: [number, number][]) =>
    coords
      .map((c, idx) => {
        const [x, y] = project(c);
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const basemapStyle = useAppStore((s) => s.basemapStyle);
  const palette = getBasemapPalette(basemapStyle);
  const scale = Math.max(0.75, Math.min(1.8, 1 + (zoom - network.zoom) * 0.18));
  const accent = palette.metroAccent;
  const flowFree = getThemeColor('--color-flow-free');
  const flowCongested = getThemeColor('--color-flow-congested');
  const roadBase = palette.roadBase;
  const casing = palette.casing;
  const textPrimary = getThemeColor('--color-text-primary');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-full"
      style={{ backgroundColor: palette.bgMain }}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <pattern id="gis-grid-fallback" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke={palette.context} strokeOpacity="0.35" strokeWidth="1" />
        </pattern>
        <filter id="heatmap-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <rect width={width} height={height} fill="url(#gis-grid-fallback)" />

      <g
        transform={`translate(${width / 2}, ${height / 2}) scale(${scale}) translate(${-width / 2}, ${-height / 2})`}
      >
        {(network.waterPolygons ?? []).map((poly, idx) => (
          <path
            key={`water-${idx}`}
            d={`${toPath(poly)} Z`}
            fill={palette.water}
            stroke={palette.context}
            strokeWidth="1"
          />
        ))}

        {network.contextSegments.map((seg, idx) => (
          <path
            key={`ctx-${idx}`}
            d={toPath(seg)}
            fill="none"
            stroke={palette.context}
            strokeWidth="2"
            strokeLinecap="round"
          />
        ))}

        {layerVisible.metroCorridors &&
          (network.metroAlignments ?? []).map((line, idx) => (
            <path
              key={`metro-${idx}`}
              d={toPath(line.coordinates)}
              fill="none"
              stroke={accent}
              strokeWidth="2.4"
              strokeDasharray="8 6"
              strokeOpacity="0.72"
            />
          ))}

        {layerVisible.roadNetwork &&
          network.roads.map((road) => {
            const st = roadStates[road.id];
            const isSelected =
              selectedTarget?.type === 'road' && selectedTarget.id === road.id;
            const d = toPath(road.coordinates);
            const color =
              layerVisible.trafficCongestion && st
                ? getCongestionColor(st.congestionLevel)
                : roadBase;

            return (
              <g
                key={road.id}
                className="cursor-pointer"
                onClick={() => onSelectTarget({ type: 'road', id: road.id })}
              >
                <path d={d} fill="none" stroke="transparent" strokeWidth="18" />
                {isSelected && (
                  <path
                    d={d}
                    fill="none"
                    stroke={accent}
                    strokeWidth="13"
                    strokeOpacity="0.28"
                    strokeLinecap="round"
                  />
                )}
                <path
                  d={d}
                  fill="none"
                  stroke={casing}
                  strokeWidth="8.5"
                  strokeLinecap="round"
                />
                {st?.isClosed && layerVisible.roadClosures ? (
                  <path
                    d={d}
                    fill="none"
                    stroke={flowCongested}
                    strokeWidth="5"
                    strokeDasharray="8 6"
                  />
                ) : (
                  <>
                    <path
                      d={d}
                      fill="none"
                      stroke={roadBase}
                      strokeWidth="4.5"
                      strokeLinecap="round"
                    />
                    {layerVisible.trafficCongestion && (
                      <path
                        d={d}
                        fill="none"
                        stroke={color}
                        strokeWidth="12"
                        strokeLinecap="round"
                        strokeOpacity="0.6"
                        filter="url(#heatmap-glow)"
                      />
                    )}
                  </>
                )}
                {layerVisible.busRoutes && (road.hasBusRoute || st?.hasDedicatedBusLane) && (
                  <path
                    d={d}
                    fill="none"
                    stroke={accent}
                    strokeWidth={st?.hasDedicatedBusLane ? '2.6' : '1.4'}
                    strokeDasharray={st?.hasDedicatedBusLane ? undefined : '4 4'}
                    transform="translate(0, 4)"
                  />
                )}
                {isSelected && (
                  <path
                    d={d}
                    fill="none"
                    stroke={accent}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          })}

        {layerVisible.trafficSignals &&
          network.intersections.map((node) => {
            const [cx, cy] = project(node.coordinates);
            const isSelected =
              selectedTarget?.type === 'intersection' && selectedTarget.id === node.id;
            return (
              <g
                key={node.id}
                className="cursor-pointer"
                onClick={() => onSelectTarget({ type: 'intersection', id: node.id })}
              >
                <circle cx={cx} cy={cy} r={14} fill="transparent" />
                {isSelected && (
                  <circle cx={cx} cy={cy} r={14} fill={textPrimary} fillOpacity="0.22" />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={10}
                  fill="#09090c"
                  stroke={isSelected || node.signalTiming.transitSignalPriority ? textPrimary : 'rgba(255,255,255,0.75)'}
                  strokeWidth="1.5"
                />
                <rect x={cx - 3.5} y={cy - 7} width={7} height={14} rx={2.5} fill="#18181b" />
                <circle cx={cx} cy={cy - 4.2} r={1.6} fill={flowCongested} />
                <circle cx={cx} cy={cy} r={1.6} fill="#f59e0b" />
                <circle cx={cx} cy={cy + 4.2} r={1.6} fill={flowFree} />
              </g>
            );
          })}
      </g>
    </svg>
  );
};
