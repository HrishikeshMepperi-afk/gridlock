import { IconLayer } from '@deck.gl/layers';
import type { CityNetwork } from '../../types/simulation';
import type { TrafficFlow } from '../../types/traffic';

export type TrafficIconType =
  | 'car'
  | 'bike'
  | 'cycle'
  | 'bus'
  | 'auto'
  | 'truck'
  | 'pedestrian';

interface TrafficVehicleAgent {
  position: [number, number];
  icon: TrafficIconType;
  size: number;
}

const ICON_SIZE = 64;
const ICON_TYPES: TrafficIconType[] = [
  'car',
  'bike',
  'cycle',
  'bus',
  'auto',
  'truck',
  'pedestrian',
];

const ICON_MAPPING: Record<
  TrafficIconType,
  { x: number; y: number; width: number; height: number; mask: boolean }
> = {
  car: { x: 0, y: 0, width: ICON_SIZE, height: ICON_SIZE, mask: false },
  bike: { x: ICON_SIZE, y: 0, width: ICON_SIZE, height: ICON_SIZE, mask: false },
  cycle: { x: ICON_SIZE * 2, y: 0, width: ICON_SIZE, height: ICON_SIZE, mask: false },
  bus: { x: ICON_SIZE * 3, y: 0, width: ICON_SIZE, height: ICON_SIZE, mask: false },
  auto: { x: ICON_SIZE * 4, y: 0, width: ICON_SIZE, height: ICON_SIZE, mask: false },
  truck: { x: ICON_SIZE * 5, y: 0, width: ICON_SIZE, height: ICON_SIZE, mask: false },
  pedestrian: { x: ICON_SIZE * 6, y: 0, width: ICON_SIZE, height: ICON_SIZE, mask: false },
};

let cachedAtlasDataUrl: string | null = null;

function drawBadge(ctx: CanvasRenderingContext2D, ox: number, ringColor: string) {
  const cx = ox + ICON_SIZE / 2;
  const cy = ICON_SIZE / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 27, 0, Math.PI * 2);
  ctx.fillStyle = '#09090c';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = ringColor;
  ctx.stroke();
  ctx.restore();
}

function drawVehicleGlyph(
  ctx: CanvasRenderingContext2D,
  type: TrafficIconType,
  ox: number
) {
  ctx.save();
  ctx.translate(ox, 0);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (type) {
    case 'car': {
      // Sedan body + roof
      ctx.beginPath();
      ctx.moveTo(18, 33);
      ctx.lineTo(22, 23);
      ctx.lineTo(40, 23);
      ctx.lineTo(45, 31);
      ctx.lineTo(48, 32);
      ctx.lineTo(48, 39);
      ctx.lineTo(16, 39);
      ctx.closePath();
      ctx.fill();

      // Cabin window cutout
      ctx.fillStyle = '#09090c';
      ctx.beginPath();
      ctx.moveTo(24, 25.5);
      ctx.lineTo(38.5, 25.5);
      ctx.lineTo(42, 31);
      ctx.lineTo(21.5, 31);
      ctx.closePath();
      ctx.fill();

      // Wheels
      ctx.fillStyle = '#09090c';
      ctx.beginPath();
      ctx.arc(23, 39, 4.5, 0, Math.PI * 2);
      ctx.arc(41, 39, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(23, 39, 2.7, 0, Math.PI * 2);
      ctx.arc(41, 39, 2.7, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'bike': {
      // Motorcycle / two-wheeler
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(21, 40, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(43, 40, 5.5, 0, Math.PI * 2);
      ctx.stroke();

      // Frame, tank & handlebars
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(21, 40);
      ctx.lineTo(29, 29);
      ctx.lineTo(37, 29);
      ctx.lineTo(43, 40);
      ctx.moveTo(35, 29);
      ctx.lineTo(39, 22);
      ctx.lineTo(43, 22);
      ctx.moveTo(23, 29);
      ctx.lineTo(30, 29);
      ctx.stroke();
      break;
    }

    case 'cycle': {
      // Bicycle
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(20, 39, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(44, 39, 6, 0, Math.PI * 2);
      ctx.stroke();

      // Diamond frame
      ctx.beginPath();
      ctx.moveTo(20, 39);
      ctx.lineTo(30, 39);
      ctx.lineTo(38, 28);
      ctx.lineTo(26, 28);
      ctx.closePath();
      ctx.moveTo(25, 24);
      ctx.lineTo(28, 24);
      ctx.moveTo(26.5, 24);
      ctx.lineTo(30, 39);
      ctx.moveTo(44, 39);
      ctx.lineTo(37, 23);
      ctx.lineTo(41, 23);
      ctx.stroke();
      break;
    }

    case 'bus': {
      // City Bus
      ctx.beginPath();
      ctx.roundRect(17, 20, 30, 19, 3.5);
      ctx.fill();

      // Windows
      ctx.fillStyle = '#09090c';
      ctx.fillRect(20, 23, 7, 7);
      ctx.fillRect(29, 23, 7, 7);
      ctx.fillRect(38, 23, 6.5, 8);

      // Wheels
      ctx.beginPath();
      ctx.arc(24, 40, 4.2, 0, Math.PI * 2);
      ctx.arc(40, 40, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(24, 40, 2.4, 0, Math.PI * 2);
      ctx.arc(40, 40, 2.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'auto': {
      // Auto-rickshaw
      ctx.beginPath();
      ctx.moveTo(19, 38);
      ctx.lineTo(19, 24);
      ctx.quadraticCurveTo(20, 19, 28, 19);
      ctx.lineTo(38, 19);
      ctx.lineTo(44, 31);
      ctx.lineTo(45, 38);
      ctx.closePath();
      ctx.fill();

      // Open cab cutout
      ctx.fillStyle = '#09090c';
      ctx.fillRect(22, 23, 12, 9);
      ctx.fillRect(36, 23, 4.5, 7);

      // Wheels
      ctx.beginPath();
      ctx.arc(23, 40, 4, 0, Math.PI * 2);
      ctx.arc(41, 40, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(23, 40, 2.2, 0, Math.PI * 2);
      ctx.arc(41, 40, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'truck': {
      // Cargo box + cab
      ctx.fillRect(16, 21, 21, 16);
      ctx.beginPath();
      ctx.moveTo(38, 25);
      ctx.lineTo(44, 25);
      ctx.lineTo(48, 31);
      ctx.lineTo(48, 37);
      ctx.lineTo(38, 37);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#09090c';
      ctx.fillRect(40, 27, 5, 4.5);

      ctx.beginPath();
      ctx.arc(23, 39, 4.3, 0, Math.PI * 2);
      ctx.arc(42, 39, 4.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(23, 39, 2.5, 0, Math.PI * 2);
      ctx.arc(42, 39, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'pedestrian': {
      // Head
      ctx.beginPath();
      ctx.arc(33, 20, 3.6, 0, Math.PI * 2);
      ctx.fill();

      // Striding body
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(33, 24);
      ctx.lineTo(31, 34);
      ctx.lineTo(25, 45);
      ctx.moveTo(31, 34);
      ctx.lineTo(38, 45);
      ctx.moveTo(26, 29);
      ctx.lineTo(32, 27);
      ctx.lineTo(39, 31);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

function getTrafficIconAtlas(): string {
  if (cachedAtlasDataUrl) return cachedAtlasDataUrl;
  if (typeof document === 'undefined') return '';

  const canvas = document.createElement('canvas');
  canvas.width = ICON_SIZE * ICON_TYPES.length;
  canvas.height = ICON_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const ringColors: Record<TrafficIconType, string> = {
    car: 'rgba(255, 255, 255, 0.72)',
    bike: 'rgba(255, 255, 255, 0.85)',
    cycle: 'rgba(34, 197, 94, 0.9)',
    bus: 'rgba(255, 255, 255, 0.95)',
    auto: 'rgba(245, 158, 11, 0.9)',
    truck: 'rgba(163, 163, 163, 0.85)',
    pedestrian: 'rgba(255, 255, 255, 0.85)',
  };

  ICON_TYPES.forEach((type, idx) => {
    const ox = idx * ICON_SIZE;
    drawBadge(ctx, ox, ringColors[type]);
    drawVehicleGlyph(ctx, type, ox);
  });

  cachedAtlasDataUrl = canvas.toDataURL('image/png');
  return cachedAtlasDataUrl;
}

function interpolatePolyline(coords: [number, number][], t: number): [number, number] {
  if (coords.length === 0) return [0, 0];
  if (coords.length === 1) return coords[0];
  const segCount = coords.length - 1;
  const scaled = Math.max(0, Math.min(0.9999, t)) * segCount;
  const idx = Math.floor(scaled);
  const localT = scaled - idx;
  const a = coords[idx];
  const b = coords[Math.min(coords.length - 1, idx + 1)];
  return [a[0] + (b[0] - a[0]) * localT, a[1] + (b[1] - a[1]) * localT];
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickModeForAgent(
  roadId: string,
  index: number,
  st: TrafficFlow
): TrafficIconType {
  if (st.isClosed) {
    if (st.hasDedicatedBusLane && index % 4 === 0) return 'bus';
    return index % 4 === 1 ? 'cycle' : 'pedestrian';
  }

  const comp = st.composition;
  const cycleWeight = Math.min(12, Math.round(comp.cyclistPph / 120));
  const pedWeight = st.isClosed ? 30 : Math.min(8, Math.round(comp.pedestrianPph / 450));
  const weights: [TrafficIconType, number][] = [
    ['bike', comp.twoWheelerPct],
    ['car', comp.carPct],
    ['auto', comp.autoRickshawPct],
    ['bus', st.hasDedicatedBusLane ? Math.max(14, comp.busPct * 1.5) : comp.busPct],
    ['truck', comp.truckPct],
    ['cycle', cycleWeight],
    ['pedestrian', pedWeight],
  ];

  const total = weights.reduce((sum, [, w]) => sum + w, 0) || 100;
  const roll = (hashString(`${roadId}:${index}`) % 1000) / 1000 * total;
  let acc = 0;
  for (const [mode, weight] of weights) {
    acc += weight;
    if (roll <= acc) return mode;
  }
  return 'car';
}

const MODE_SPEED_FACTOR: Record<TrafficIconType, number> = {
  bike: 1.08,
  car: 1.0,
  auto: 0.92,
  bus: 0.88,
  truck: 0.78,
  cycle: 0.56,
  pedestrian: 0.36,
};

export function buildTrafficFlowLayer(
  network: CityNetwork,
  flows: Record<string, TrafficFlow>,
  tick: number
) {
  const agents: TrafficVehicleAgent[] = [];

  for (const road of network.roads) {
    const st = flows[road.id];
    if (!st) continue;
    if (st.isClosed && st.volumeVph === 0 && st.composition.pedestrianPph < 200) continue;

    const speedNorm = Math.max(0.25, st.avgSpeedKmh / 36);
    const count = st.isClosed
      ? 3
      : Math.max(2, Math.min(6, Math.round(st.volumeVph / 750)));

    for (let i = 0; i < count; i++) {
      const icon = pickModeForAgent(road.id, i, st);
      const busBoost = icon === 'bus' && st.hasDedicatedBusLane ? 1.25 : 1;
      const modeFactor = MODE_SPEED_FACTOR[icon] * busBoost;
      const offset = (tick * speedNorm * modeFactor + i / count) % 1;
      agents.push({
        position: interpolatePolyline(road.coordinates, offset),
        icon,
        size: icon === 'bus' || icon === 'truck' ? 22 : 20,
      });
    }
  }

  return new IconLayer<TrafficVehicleAgent>({
    id: 'gridlock-traffic-icons',
    data: agents,
    iconAtlas: getTrafficIconAtlas(),
    iconMapping: ICON_MAPPING,
    getIcon: (d) => d.icon,
    getPosition: (d) => d.position,
    getSize: (d) => d.size,
    sizeUnits: 'pixels',
    sizeMinPixels: 15,
    sizeMaxPixels: 24,
    billboard: true,
    pickable: false,
  });
}
