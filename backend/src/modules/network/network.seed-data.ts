import { createHash } from 'node:crypto';
import type {
  Coordinate,
  GeoJsonLineString,
  GeoJsonPoint,
  GeoJsonPolygon,
  JunctionType,
  RoadType,
  SignalTiming,
  VehicleComposition,
} from '../../types/network.js';
import type { CitySummary } from '../../types/project.js';

export interface SeedCityDefinition extends CitySummary {
  boundary: GeoJsonPolygon;
}

export interface SeedRoadDefinition {
  id: string;
  key: string;
  citySlug: string;
  osmWayId: string;
  name: string;
  locality: string;
  roadType: RoadType;
  lanes: number;
  carriagewayWidthM: number;
  footpathWidthM: number;
  speedLimitKmh: number;
  lengthMeters: number;
  geometry: GeoJsonLineString;
  baseVolumeVph: number;
  baseSpeedKmh: number;
  baseCongestionScore: number;
  baseComposition: VehicleComposition;
  hasBusRoute: boolean;
  hasMetroAlignment: boolean;
  busRidershipDaily: number;
  oneWay: boolean;
  metadata: Record<string, unknown>;
}

export interface SeedIntersectionDefinition {
  id: string;
  key: string;
  citySlug: string;
  osmNodeId: string;
  name: string;
  locality: string;
  junctionType: JunctionType;
  geometry: GeoJsonPoint;
  connectedRoadKeys: string[];
  hasTrafficSignal: boolean;
  signalTiming: SignalTiming;
  avgDelaySec: number;
  queueLengthMeters: number;
  pedestrianVolumePph: number;
  hasPedestrianCrossing: boolean;
}

/**
 * Generates a deterministic RFC 4122-shaped UUID from a stable domain key
 * so repeated seed runs never produce duplicate primary keys.
 */
export function deterministicUuid(namespaceKey: string): string {
  const hex = createHash('sha256').update(`gridlock:${namespaceKey}`).digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}

function bboxToPolygon(
  minLng: number,
  minLat: number,
  maxLng: number,
  maxLat: number
): GeoJsonPolygon {
  return {
    type: 'Polygon',
    coordinates: [
      [
        [minLng, minLat],
        [maxLng, minLat],
        [maxLng, maxLat],
        [minLng, maxLat],
        [minLng, minLat],
      ],
    ],
  };
}

function lineString(coordinates: Coordinate[]): GeoJsonLineString {
  return { type: 'LineString', coordinates };
}

function point(coordinates: Coordinate): GeoJsonPoint {
  return { type: 'Point', coordinates };
}

const DEFAULT_IT_MIX: VehicleComposition = {
  twoWheelerPct: 48,
  carPct: 29,
  autoRickshawPct: 13,
  busPct: 7,
  truckPct: 3,
  cyclistPph: 110,
  pedestrianPph: 2600,
};

const DEFAULT_CBD_MIX: VehicleComposition = {
  twoWheelerPct: 41,
  carPct: 30,
  autoRickshawPct: 17,
  busPct: 9,
  truckPct: 3,
  cyclistPph: 130,
  pedestrianPph: 4200,
};

/**
 * Initial Indian cities from the Gridlock platform dataset (`frontend/src/data/cities/`).
 */
export const SEED_CITIES: SeedCityDefinition[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    slug: 'hyderabad-hitec',
    name: 'Hyderabad',
    state: 'Telangana',
    country: 'India',
    authorityLabel: 'GHMC · HMDA · Hyderabad Traffic Police',
    availability: 'available',
    centerPoint: point([78.382, 17.442]),
    boundary: bboxToPolygon(78.348, 17.418, 78.426, 17.468),
    defaultZoom: 13.5,
    mappedRoadSegments: 4850,
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    slug: 'bengaluru-orr',
    name: 'Bengaluru',
    state: 'Karnataka',
    country: 'India',
    authorityLabel: 'BBMP · DULT · Bengaluru Traffic Police',
    availability: 'available',
    centerPoint: point([77.6975, 12.9565]),
    boundary: bboxToPolygon(77.668, 12.926, 77.732, 12.988),
    defaultZoom: 13.7,
    mappedRoadSegments: 5100,
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    slug: 'mumbai-bkc',
    name: 'Mumbai',
    state: 'Maharashtra',
    country: 'India',
    authorityLabel: 'BMC · MMRDA · Mumbai Traffic Police',
    availability: 'available',
    centerPoint: point([72.8645, 19.0645]),
    boundary: bboxToPolygon(72.842, 19.048, 72.888, 19.082),
    defaultZoom: 14.1,
    mappedRoadSegments: 5800,
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    slug: 'delhi-central',
    name: 'New Delhi',
    state: 'Delhi NCT',
    country: 'India',
    authorityLabel: 'NDMC · UTTIPEC · Delhi Traffic Police',
    availability: 'available',
    centerPoint: point([77.2245, 28.6285]),
    boundary: bboxToPolygon(77.204, 28.612, 77.252, 28.645),
    defaultZoom: 14.0,
    mappedRoadSegments: 5400,
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    slug: 'chennai-central',
    name: 'Chennai',
    state: 'Tamil Nadu',
    country: 'India',
    authorityLabel: 'GCC · CUMTA · Greater Chennai Traffic Police',
    availability: 'sample',
    centerPoint: point([80.2465, 13.0385]),
    boundary: bboxToPolygon(80.218, 13.008, 80.274, 13.068),
    defaultZoom: 13.7,
    mappedRoadSegments: 3600,
  },
  {
    id: '11111111-1111-4111-8111-111111111106',
    slug: 'pune-central',
    name: 'Pune',
    state: 'Maharashtra',
    country: 'India',
    authorityLabel: 'PMC · PMRDA · Pune Traffic Police',
    availability: 'sample',
    centerPoint: point([73.8445, 18.5245]),
    boundary: bboxToPolygon(73.818, 18.504, 73.872, 18.546),
    defaultZoom: 13.9,
    mappedRoadSegments: 3100,
  },
];

function makeRoad(
  citySlug: string,
  key: string,
  osmWayId: string,
  name: string,
  locality: string,
  district: string,
  roadType: RoadType,
  lanes: number,
  carriagewayWidthM: number,
  footpathWidthM: number,
  speedLimitKmh: number,
  lengthMeters: number,
  coordinates: Coordinate[],
  baseVolumeVph: number,
  baseSpeedKmh: number,
  baseCongestionScore: number,
  baseComposition: VehicleComposition,
  opts: {
    hasBusRoute: boolean;
    hasMetroAlignment?: boolean;
    busRouteIds?: string[];
    busRidershipDaily?: number;
    spilloverRoadKeys?: string[];
    oneWay?: boolean;
  }
): SeedRoadDefinition {
  return {
    id: deterministicUuid(`road:${key}`),
    key,
    citySlug,
    osmWayId,
    name,
    locality,
    roadType,
    lanes,
    carriagewayWidthM,
    footpathWidthM,
    speedLimitKmh,
    lengthMeters,
    geometry: lineString(coordinates),
    baseVolumeVph,
    baseSpeedKmh,
    baseCongestionScore,
    baseComposition,
    hasBusRoute: opts.hasBusRoute,
    hasMetroAlignment: Boolean(opts.hasMetroAlignment),
    busRidershipDaily: opts.busRidershipDaily ?? 0,
    oneWay: Boolean(opts.oneWay),
    metadata: {
      sourceKey: key,
      district,
      busRouteIds: opts.busRouteIds ?? [],
      spilloverRoadKeys: opts.spilloverRoadKeys ?? [],
    },
  };
}

function makeIntersection(
  citySlug: string,
  key: string,
  osmNodeId: string,
  name: string,
  locality: string,
  junctionType: JunctionType,
  coordinates: Coordinate,
  connectedRoadKeys: string[],
  signalTiming: SignalTiming,
  avgDelaySec: number,
  queueLengthMeters: number,
  pedestrianVolumePph: number,
  hasPedestrianCrossing = true
): SeedIntersectionDefinition {
  return {
    id: deterministicUuid(`intersection:${key}`),
    key,
    citySlug,
    osmNodeId,
    name,
    locality,
    junctionType,
    geometry: point(coordinates),
    connectedRoadKeys,
    hasTrafficSignal: true,
    signalTiming,
    avgDelaySec,
    queueLengthMeters,
    pedestrianVolumePph,
    hasPedestrianCrossing,
  };
}

/**
 * Initial corridor & intersection records sourced directly from `frontend/src/data/cities/`.
 */
export const SEED_ROADS: SeedRoadDefinition[] = [
  // Hyderabad (HITEC City, Madhapur, Gachibowli, Raidurg, Jubilee Hills)
  makeRoad(
    'hyderabad-hitec',
    'hyd-hitec-main',
    'way/7710102',
    'HITEC City Main Road (Cyber Towers – Mindspace)',
    'HITEC City',
    'Madhapur',
    'transit_corridor',
    6,
    21,
    2.2,
    50,
    2140,
    [
      [78.3812, 17.4508],
      [78.3788, 17.4452],
      [78.3764, 17.4398],
    ],
    4460,
    15.8,
    0.92,
    {
      twoWheelerPct: 48,
      carPct: 28,
      autoRickshawPct: 14,
      busPct: 7,
      truckPct: 3,
      cyclistPph: 140,
      pedestrianPph: 3400,
    },
    {
      hasBusRoute: true,
      hasMetroAlignment: true,
      busRouteIds: ['tgsrtc-195', 'tgsrtc-216'],
      busRidershipDaily: 78400,
      spilloverRoadKeys: ['hyd-madhapur-rd', 'hyd-old-mumbai'],
    }
  ),
  makeRoad(
    'hyderabad-hitec',
    'hyd-madhapur-rd',
    'way/7710160',
    'Madhapur Main Road (Cyber Towers – Jubilee Hills Rd 36)',
    'Madhapur',
    'Madhapur / Jubilee Hills',
    'arterial',
    4,
    15,
    1.6,
    45,
    2680,
    [
      [78.3812, 17.4508],
      [78.3902, 17.4468],
      [78.3994, 17.4418],
      [78.4078, 17.4322],
    ],
    3360,
    19.8,
    0.81,
    {
      twoWheelerPct: 51,
      carPct: 24,
      autoRickshawPct: 16,
      busPct: 6,
      truckPct: 3,
      cyclistPph: 110,
      pedestrianPph: 2900,
    },
    {
      hasBusRoute: true,
      hasMetroAlignment: true,
      busRouteIds: ['tgsrtc-10h'],
      busRidershipDaily: 56400,
      spilloverRoadKeys: ['hyd-hitec-main', 'hyd-inorbit-rd'],
    }
  ),
  makeRoad(
    'hyderabad-hitec',
    'hyd-old-mumbai',
    'way/7710218',
    'Old Mumbai Highway (Gachibowli – Biodiversity Junction)',
    'Gachibowli',
    'Gachibowli',
    'ring_road',
    6,
    22,
    1.8,
    55,
    2740,
    [
      [78.3552, 17.4408],
      [78.3662, 17.4388],
      [78.3764, 17.4368],
    ],
    4120,
    23.4,
    0.8,
    {
      twoWheelerPct: 45,
      carPct: 31,
      autoRickshawPct: 12,
      busPct: 6,
      truckPct: 6,
      cyclistPph: 95,
      pedestrianPph: 1850,
    },
    {
      hasBusRoute: true,
      busRouteIds: ['tgsrtc-216'],
      busRidershipDaily: 63800,
      spilloverRoadKeys: ['hyd-hitec-main', 'hyd-gachibowli-miya'],
    }
  ),
  makeRoad(
    'hyderabad-hitec',
    'hyd-gachibowli-miya',
    'way/7710301',
    'Gachibowli – Kondapur Arterial (Kothaguda Flyover)',
    'Gachibowli',
    'Gachibowli / Kondapur',
    'flyover',
    6,
    21,
    1.5,
    55,
    2520,
    [
      [78.3552, 17.4408],
      [78.3642, 17.4484],
      [78.3718, 17.4562],
    ],
    3840,
    21.8,
    0.83,
    {
      twoWheelerPct: 49,
      carPct: 29,
      autoRickshawPct: 11,
      busPct: 6,
      truckPct: 5,
      cyclistPph: 80,
      pedestrianPph: 1620,
    },
    {
      hasBusRoute: true,
      busRouteIds: ['tgsrtc-195'],
      busRidershipDaily: 49200,
      spilloverRoadKeys: ['hyd-hitec-main', 'hyd-old-mumbai'],
    }
  ),
  makeRoad(
    'hyderabad-hitec',
    'hyd-inorbit-rd',
    'way/7710388',
    'Durgam Cheruvu Cable Bridge – Inorbit Mall Road',
    'Raidurg / Jubilee Hills',
    'Knowledge City',
    'flyover',
    4,
    16,
    2.4,
    50,
    2320,
    [
      [78.3764, 17.4398],
      [78.3822, 17.4342],
      [78.3932, 17.4328],
      [78.4078, 17.4322],
    ],
    2820,
    27.6,
    0.65,
    {
      twoWheelerPct: 44,
      carPct: 36,
      autoRickshawPct: 12,
      busPct: 5,
      truckPct: 3,
      cyclistPph: 165,
      pedestrianPph: 2100,
    },
    {
      hasBusRoute: true,
      busRouteIds: ['tgsrtc-195'],
      busRidershipDaily: 33400,
      spilloverRoadKeys: ['hyd-hitec-main', 'hyd-madhapur-rd'],
    }
  ),
  makeRoad(
    'hyderabad-hitec',
    'hyd-kothaguda-hitec',
    'way/7710412',
    'Kothaguda – Cyber Towers Metro Feeder Corridor',
    'Madhapur',
    'Madhapur',
    'collector',
    4,
    14,
    1.4,
    40,
    1520,
    [
      [78.3718, 17.4562],
      [78.3768, 17.4536],
      [78.3812, 17.4508],
    ],
    2340,
    18.8,
    0.74,
    {
      twoWheelerPct: 53,
      carPct: 21,
      autoRickshawPct: 19,
      busPct: 5,
      truckPct: 2,
      cyclistPph: 120,
      pedestrianPph: 3150,
    },
    {
      hasBusRoute: true,
      busRouteIds: ['tgsrtc-10h'],
      busRidershipDaily: 38900,
      spilloverRoadKeys: ['hyd-hitec-main', 'hyd-gachibowli-miya'],
    }
  ),
  makeRoad(
    'hyderabad-hitec',
    'hyd-jubilee-banjara',
    'way/7710518',
    'Jubilee Hills Checkpost – Banjara Hills Rd No. 1',
    'Jubilee Hills / Banjara Hills',
    'Jubilee Hills',
    'arterial',
    4,
    16,
    2.0,
    45,
    2180,
    [
      [78.4078, 17.4322],
      [78.4148, 17.4284],
      [78.4224, 17.4242],
    ],
    3180,
    21.2,
    0.77,
    {
      twoWheelerPct: 43,
      carPct: 35,
      autoRickshawPct: 14,
      busPct: 6,
      truckPct: 2,
      cyclistPph: 90,
      pedestrianPph: 2300,
    },
    {
      hasBusRoute: true,
      busRouteIds: ['tgsrtc-10h'],
      busRidershipDaily: 44600,
      spilloverRoadKeys: ['hyd-madhapur-rd', 'hyd-inorbit-rd'],
    }
  ),
  makeRoad(
    'hyderabad-hitec',
    'hyd-ayyappa-society',
    'way/7710590',
    '100 Feet Road Ayyappa Society – Madhapur',
    'Madhapur',
    'Madhapur',
    'collector',
    4,
    14,
    1.2,
    40,
    1680,
    [
      [78.3812, 17.4508],
      [78.3894, 17.4548],
      [78.3976, 17.4518],
    ],
    2120,
    16.4,
    0.76,
    {
      twoWheelerPct: 56,
      carPct: 19,
      autoRickshawPct: 18,
      busPct: 4,
      truckPct: 3,
      cyclistPph: 135,
      pedestrianPph: 3800,
    },
    {
      hasBusRoute: false,
      busRouteIds: [],
      busRidershipDaily: 0,
      spilloverRoadKeys: ['hyd-madhapur-rd', 'hyd-kothaguda-hitec'],
    }
  ),

  // Bengaluru
  makeRoad(
    'bengaluru-orr',
    'blr-orr-north',
    'way/24810211',
    'Outer Ring Road (KR Puram – Marathahalli)',
    'Marathahalli',
    'Marathahalli',
    'ring_road',
    6,
    22,
    1.6,
    55,
    2860,
    [
      [77.6952, 12.9824],
      [77.6986, 12.9708],
      [77.7012, 12.9592],
    ],
    4820,
    15.6,
    0.92,
    DEFAULT_IT_MIX,
    {
      hasBusRoute: true,
      hasMetroAlignment: true,
      busRouteIds: ['bmtc-500d', 'bmtc-500ca'],
      busRidershipDaily: 98400,
    }
  ),
  makeRoad(
    'bengaluru-orr',
    'blr-orr-south',
    'way/24810219',
    'Outer Ring Road (Marathahalli – Bellandur)',
    'Kadubeesanahalli',
    'Kadubeesanahalli / Bellandur',
    'transit_corridor',
    6,
    22,
    1.5,
    55,
    3120,
    [
      [77.7012, 12.9592],
      [77.6968, 12.9462],
      [77.6884, 12.9342],
    ],
    5140,
    13.8,
    0.95,
    { ...DEFAULT_IT_MIX, busPct: 9, carPct: 27 },
    {
      hasBusRoute: true,
      hasMetroAlignment: true,
      busRouteIds: ['bmtc-500d', 'bmtc-500ca'],
      busRidershipDaily: 112000,
    }
  ),
  makeRoad(
    'bengaluru-orr',
    'blr-old-airport-east',
    'way/24810402',
    'HAL Old Airport Road (Indiranagar – Marathahalli Bridge)',
    'Indiranagar / HAL',
    'HAL / Marathahalli',
    'arterial',
    6,
    20,
    1.8,
    50,
    2940,
    [
      [77.6728, 12.9588],
      [77.6872, 12.9582],
      [77.7012, 12.9592],
    ],
    3920,
    18.4,
    0.84,
    DEFAULT_IT_MIX,
    { hasBusRoute: true, busRouteIds: ['bmtc-335e'], busRidershipDaily: 84200 }
  ),
  makeRoad(
    'bengaluru-orr',
    'blr-varthur-whitefield',
    'way/24810510',
    'Varthur Main Road (Marathahalli – Whitefield)',
    'Whitefield',
    'Kundalahalli / Whitefield',
    'arterial',
    4,
    15,
    1.4,
    45,
    2780,
    [
      [77.7012, 12.9592],
      [77.7144, 12.9584],
      [77.7276, 12.9598],
    ],
    3480,
    16.9,
    0.87,
    DEFAULT_IT_MIX,
    { hasBusRoute: true, busRouteIds: ['bmtc-335e'], busRidershipDaily: 71600 }
  ),
  makeRoad(
    'bengaluru-orr',
    'blr-kundalahalli',
    'way/24810644',
    'ITPL / Brookefield Link Road',
    'Whitefield',
    'Brookefield',
    'collector',
    4,
    14,
    1.5,
    40,
    2450,
    [
      [77.6986, 12.9708],
      [77.7128, 12.9682],
      [77.7242, 12.9694],
    ],
    2680,
    20.2,
    0.76,
    DEFAULT_IT_MIX,
    { hasBusRoute: true, busRouteIds: ['bmtc-500ca'], busRidershipDaily: 44100 }
  ),
  makeRoad(
    'bengaluru-orr',
    'blr-panathur-rd',
    'way/24810890',
    'Panathur – Kadubeesanahalli Cross Road',
    'Kadubeesanahalli',
    'Kadubeesanahalli',
    'collector',
    2,
    9,
    1.0,
    35,
    2180,
    [
      [77.6968, 12.9462],
      [77.7086, 12.9438],
      [77.7196, 12.9464],
    ],
    1940,
    14.4,
    0.86,
    { ...DEFAULT_IT_MIX, twoWheelerPct: 55, carPct: 22, autoRickshawPct: 17 },
    { hasBusRoute: false }
  ),

  // Mumbai
  makeRoad(
    'mumbai-bkc',
    'mum-bkc-main',
    'way/4180101',
    'Bandra-Kurla Complex Road (Kalanagar – Bharat Nagar)',
    'Bandra-Kurla Complex',
    'Bandra-Kurla Complex',
    'transit_corridor',
    6,
    21,
    2.5,
    45,
    2480,
    [
      [72.8516, 19.0612],
      [72.8612, 19.0648],
      [72.8712, 19.0672],
    ],
    3860,
    17.8,
    0.85,
    DEFAULT_CBD_MIX,
    {
      hasBusRoute: true,
      hasMetroAlignment: true,
      busRouteIds: ['best-b1'],
      busRidershipDaily: 82400,
    }
  ),
  makeRoad(
    'mumbai-bkc',
    'mum-gblock-ring',
    'way/4180152',
    'G-Block Spine & Jio Garden Avenue',
    'BKC G-Block',
    'Bandra-Kurla Complex',
    'arterial',
    4,
    15,
    2.1,
    35,
    1840,
    [
      [72.8612, 19.0648],
      [72.8648, 19.0692],
      [72.8726, 19.0698],
      [72.8712, 19.0672],
    ],
    2640,
    15.2,
    0.83,
    { ...DEFAULT_CBD_MIX, pedestrianPph: 6800 },
    { hasBusRoute: true, busRouteIds: ['best-b1'], busRidershipDaily: 61800 }
  ),
  makeRoad(
    'mumbai-bkc',
    'mum-weh-bandra',
    'way/4180208',
    'Western Express Highway (Bandra – Vakola)',
    'Bandra East',
    'Bandra East',
    'ring_road',
    8,
    28,
    1.6,
    60,
    2620,
    [
      [72.8476, 19.0558],
      [72.8516, 19.0612],
      [72.8548, 19.0724],
      [72.8566, 19.0788],
    ],
    5420,
    24.4,
    0.88,
    DEFAULT_CBD_MIX,
    { hasBusRoute: true, busRouteIds: ['best-b1'], busRidershipDaily: 94200 }
  ),
  makeRoad(
    'mumbai-bkc',
    'mum-bkc-connector',
    'way/4180260',
    'BKC – Chunabhatti Connector Flyover',
    'Kurla / BKC East',
    'BKC East',
    'flyover',
    4,
    16,
    1.2,
    55,
    2150,
    [
      [72.8712, 19.0672],
      [72.8784, 19.0626],
      [72.8842, 19.0578],
    ],
    3120,
    29.2,
    0.69,
    DEFAULT_CBD_MIX,
    { hasBusRoute: true, busRouteIds: ['best-b1'], busRidershipDaily: 42100 }
  ),
  makeRoad(
    'mumbai-bkc',
    'mum-sclr-link',
    'way/4180312',
    'Santacruz–Chembur Link Road (SCLR)',
    'Kurla West',
    'Kurla West',
    'flyover',
    4,
    15,
    1.4,
    50,
    2340,
    [
      [72.8566, 19.0752],
      [72.8686, 19.0744],
      [72.8812, 19.0736],
    ],
    3340,
    21.8,
    0.78,
    DEFAULT_CBD_MIX,
    { hasBusRoute: true, busRouteIds: ['best-b1'], busRidershipDaily: 53600 }
  ),

  // New Delhi
  makeRoad(
    'delhi-central',
    'del-cp-outer',
    'way/6610101',
    'Connaught Place Outer Circle (Connaught Circus)',
    'Connaught Place',
    'Connaught Place',
    'transit_corridor',
    4,
    16,
    3.0,
    40,
    2140,
    [
      [77.2166, 28.6348],
      [77.2226, 28.6344],
      [77.2232, 28.6292],
      [77.2174, 28.6286],
      [77.2154, 28.6321],
      [77.2166, 28.6348],
    ],
    3120,
    17.2,
    0.84,
    { ...DEFAULT_CBD_MIX, pedestrianPph: 9400 },
    {
      hasBusRoute: true,
      hasMetroAlignment: true,
      busRouteIds: ['dtc-522'],
      busRidershipDaily: 71400,
    }
  ),
  makeRoad(
    'delhi-central',
    'del-barakhamba',
    'way/6610144',
    'Barakhamba Road (Connaught Place – Mandi House)',
    'Connaught Place',
    'Central Delhi',
    'boulevard',
    6,
    21,
    2.5,
    50,
    1620,
    [
      [77.2226, 28.6316],
      [77.2286, 28.6292],
      [77.2342, 28.6262],
    ],
    3480,
    24.1,
    0.74,
    DEFAULT_CBD_MIX,
    {
      hasBusRoute: true,
      hasMetroAlignment: true,
      busRouteIds: ['dtc-522'],
      busRidershipDaily: 54200,
    }
  ),
  makeRoad(
    'delhi-central',
    'del-kg-marg',
    'way/6610212',
    'Kasturba Gandhi Marg (CP – India Gate)',
    'India Gate',
    'Lutyens Delhi',
    'boulevard',
    6,
    21,
    2.6,
    50,
    1840,
    [
      [77.2202, 28.6288],
      [77.2238, 28.6232],
      [77.2278, 28.6164],
    ],
    3260,
    26.8,
    0.69,
    DEFAULT_CBD_MIX,
    { hasBusRoute: true, busRouteIds: ['dtc-522'], busRidershipDaily: 48600 }
  ),
  makeRoad(
    'delhi-central',
    'del-janpath',
    'way/6610250',
    'Janpath (Connaught Place – Kartavya Path)',
    'Central Vista',
    'Central Vista',
    'arterial',
    4,
    16,
    2.8,
    45,
    1780,
    [
      [77.2188, 28.6286],
      [77.2186, 28.6224],
      [77.2184, 28.6156],
    ],
    2480,
    25.4,
    0.64,
    DEFAULT_CBD_MIX,
    { hasBusRoute: true, busRouteIds: ['dtc-522'], busRidershipDaily: 39800 }
  ),
  makeRoad(
    'delhi-central',
    'del-bsz-marg',
    'way/6610310',
    'Bahadur Shah Zafar Marg (ITO – Delhi Gate)',
    'ITO',
    'ITO Corridor',
    'boulevard',
    6,
    22,
    2.0,
    50,
    1920,
    [
      [77.2414, 28.6282],
      [77.2408, 28.6344],
      [77.2402, 28.6406],
    ],
    4180,
    16.4,
    0.89,
    DEFAULT_CBD_MIX,
    { hasBusRoute: true, busRouteIds: ['dtc-522'], busRidershipDaily: 89200 }
  ),
  makeRoad(
    'delhi-central',
    'del-tilak-marg',
    'way/6610388',
    'Tilak Marg (Mandi House – ITO)',
    'ITO',
    'Supreme Court / ITO',
    'arterial',
    6,
    21,
    2.2,
    50,
    1540,
    [
      [77.2342, 28.6262],
      [77.2378, 28.6272],
      [77.2414, 28.6282],
    ],
    3640,
    18.8,
    0.83,
    DEFAULT_CBD_MIX,
    { hasBusRoute: true, busRouteIds: ['dtc-522'], busRidershipDaily: 64100 }
  ),

  // Chennai
  makeRoad(
    'chennai-central',
    'chn-anna-salai',
    'way/8120101',
    'Anna Salai (Nandanam – Guindy)',
    'Nandanam',
    'Nandanam / Teynampet',
    'boulevard',
    6,
    22,
    2.2,
    50,
    3180,
    [
      [80.2542, 13.0542],
      [80.2448, 13.0384],
      [80.2356, 13.0252],
      [80.2242, 13.0138],
    ],
    4320,
    21.4,
    0.84,
    DEFAULT_CBD_MIX,
    {
      hasBusRoute: true,
      hasMetroAlignment: true,
      busRouteIds: ['mtc-21g'],
      busRidershipDaily: 92400,
    }
  ),
  makeRoad(
    'chennai-central',
    'chn-usman-rd',
    'way/8120144',
    'Usman Road & Pondy Bazaar Corridor',
    'T. Nagar',
    'T. Nagar',
    'transit_corridor',
    4,
    15,
    2.4,
    35,
    1960,
    [
      [80.2328, 13.0504],
      [80.2336, 13.0412],
      [80.2344, 13.0318],
    ],
    2680,
    14.8,
    0.88,
    { ...DEFAULT_CBD_MIX, pedestrianPph: 8900 },
    { hasBusRoute: true, busRouteIds: ['mtc-21g'], busRidershipDaily: 68200 }
  ),
  makeRoad(
    'chennai-central',
    'chn-sardar-patel',
    'way/8120210',
    'Sardar Patel Road (Guindy – Adyar Signal)',
    'Adyar',
    'Adyar / IIT Madras',
    'boulevard',
    6,
    21,
    2.0,
    55,
    3420,
    [
      [80.2242, 13.0138],
      [80.2392, 13.0118],
      [80.2564, 13.0102],
    ],
    3940,
    24.6,
    0.78,
    DEFAULT_IT_MIX,
    { hasBusRoute: true, busRouteIds: ['mtc-21g'], busRidershipDaily: 74100 }
  ),

  // Pune
  makeRoad(
    'pune-central',
    'pun-fc-road',
    'way/9120101',
    'Fergusson College Road (Goodluck Chowk – Shivajinagar)',
    'Deccan Gymkhana',
    'Deccan Gymkhana',
    'transit_corridor',
    4,
    15,
    2.6,
    40,
    2180,
    [
      [73.8404, 18.5154],
      [73.8414, 18.5228],
      [73.8428, 18.5308],
    ],
    2860,
    18.6,
    0.81,
    { ...DEFAULT_CBD_MIX, twoWheelerPct: 54, carPct: 21 },
    {
      hasBusRoute: true,
      busRouteIds: ['pmpml-11'],
      busRidershipDaily: 58400,
      oneWay: true,
    }
  ),
  makeRoad(
    'pune-central',
    'pun-jm-road',
    'way/9120144',
    'Jangli Maharaj Road (Sancheti – Deccan)',
    'Shivajinagar',
    'Shivajinagar / Deccan',
    'arterial',
    4,
    16,
    2.5,
    45,
    2240,
    [
      [73.8498, 18.5304],
      [73.8474, 18.5226],
      [73.8438, 18.5158],
    ],
    3120,
    21.2,
    0.77,
    { ...DEFAULT_CBD_MIX, twoWheelerPct: 53, carPct: 22 },
    {
      hasBusRoute: true,
      busRouteIds: ['pmpml-11'],
      busRidershipDaily: 64200,
      oneWay: true,
    }
  ),
  makeRoad(
    'pune-central',
    'pun-university-rd',
    'way/9120210',
    'Ganeshkhind / University Road (Shivajinagar – Aundh)',
    'Shivajinagar',
    'Shivajinagar',
    'boulevard',
    6,
    21,
    2.0,
    50,
    2680,
    [
      [73.8498, 18.5304],
      [73.8396, 18.5356],
      [73.8286, 18.5418],
    ],
    3940,
    17.4,
    0.87,
    { ...DEFAULT_IT_MIX, twoWheelerPct: 54 },
    {
      hasBusRoute: true,
      hasMetroAlignment: true,
      busRouteIds: ['pmpml-11'],
      busRidershipDaily: 78600,
    }
  ),
];

export const SEED_INTERSECTIONS: SeedIntersectionDefinition[] = [
  // Hyderabad (HITEC City, Madhapur, Gachibowli, Kondapur, Jubilee Hills)
  makeIntersection(
    'hyderabad-hitec',
    'hyd-int-cybertowers',
    'node/992011',
    'Cyber Towers Junction',
    'HITEC City',
    'signalized',
    [78.3812, 17.4508],
    ['hyd-hitec-main', 'hyd-madhapur-rd', 'hyd-kothaguda-hitec', 'hyd-ayyappa-society'],
    {
      cycleLengthSec: 120,
      greenSplitPercent: 50,
      transitSignalPriority: false,
      pedestrianPhaseSec: 22,
    },
    68,
    245,
    5200,
    true
  ),
  makeIntersection(
    'hyderabad-hitec',
    'hyd-int-mindspace',
    'node/992045',
    'Mindspace Junction & Raidurg Underpass',
    'Raidurg / HITEC City',
    'grade_separated',
    [78.3764, 17.4398],
    ['hyd-hitec-main', 'hyd-inorbit-rd', 'hyd-old-mumbai'],
    {
      cycleLengthSec: 110,
      greenSplitPercent: 48,
      transitSignalPriority: true,
      pedestrianPhaseSec: 20,
    },
    54,
    190,
    6100,
    true
  ),
  makeIntersection(
    'hyderabad-hitec',
    'hyd-int-gachibowli',
    'node/992089',
    'Gachibowli Flyover Junction',
    'Gachibowli',
    'grade_separated',
    [78.3552, 17.4408],
    ['hyd-old-mumbai', 'hyd-gachibowli-miya'],
    {
      cycleLengthSec: 115,
      greenSplitPercent: 52,
      transitSignalPriority: false,
      pedestrianPhaseSec: 18,
    },
    58,
    210,
    3100,
    false
  ),
  makeIntersection(
    'hyderabad-hitec',
    'hyd-int-kothaguda',
    'node/992104',
    'Kothaguda Junction',
    'Kondapur / Madhapur',
    'signalized',
    [78.3718, 17.4562],
    ['hyd-gachibowli-miya', 'hyd-kothaguda-hitec'],
    {
      cycleLengthSec: 105,
      greenSplitPercent: 50,
      transitSignalPriority: false,
      pedestrianPhaseSec: 20,
    },
    49,
    165,
    3600,
    true
  ),
  makeIntersection(
    'hyderabad-hitec',
    'hyd-int-jubilee-checkpost',
    'node/992140',
    'Jubilee Hills Checkpost Junction',
    'Jubilee Hills',
    'signalized',
    [78.4078, 17.4322],
    ['hyd-madhapur-rd', 'hyd-inorbit-rd', 'hyd-jubilee-banjara'],
    {
      cycleLengthSec: 110,
      greenSplitPercent: 50,
      transitSignalPriority: true,
      pedestrianPhaseSec: 22,
    },
    53,
    185,
    4800,
    true
  ),

  // Bengaluru
  makeIntersection(
    'bengaluru-orr',
    'blr-int-marathahalli',
    'node/31204111',
    'Marathahalli Bridge Junction (ORR & HAL Rd)',
    'Marathahalli',
    'grade_separated',
    [77.7012, 12.9592],
    ['blr-orr-north', 'blr-orr-south', 'blr-old-airport-east', 'blr-varthur-whitefield'],
    {
      cycleLengthSec: 130,
      greenSplitPercent: 48,
      transitSignalPriority: false,
      pedestrianPhaseSec: 22,
    },
    74,
    290,
    6200,
    true
  ),
  makeIntersection(
    'bengaluru-orr',
    'blr-int-kadubeesanahalli',
    'node/31204155',
    'Kadubeesanahalli Flyover Junction',
    'Kadubeesanahalli',
    'grade_separated',
    [77.6968, 12.9462],
    ['blr-orr-south', 'blr-panathur-rd'],
    {
      cycleLengthSec: 115,
      greenSplitPercent: 52,
      transitSignalPriority: true,
      pedestrianPhaseSec: 20,
    },
    58,
    215,
    4800,
    true
  ),
  makeIntersection(
    'bengaluru-orr',
    'blr-int-karthiknagar',
    'node/31204202',
    'Karthik Nagar Junction',
    'Marathahalli',
    'signalized',
    [77.6986, 12.9708],
    ['blr-orr-north', 'blr-kundalahalli'],
    {
      cycleLengthSec: 110,
      greenSplitPercent: 50,
      transitSignalPriority: false,
      pedestrianPhaseSec: 20,
    },
    52,
    180,
    3900,
    true
  ),

  // Mumbai
  makeIntersection(
    'mumbai-bkc',
    'mum-int-kalanagar',
    'node/5510201',
    'Kalanagar Junction (WEH & BKC)',
    'Bandra East',
    'grade_separated',
    [72.8516, 19.0612],
    ['mum-bkc-main', 'mum-weh-bandra'],
    {
      cycleLengthSec: 120,
      greenSplitPercent: 50,
      transitSignalPriority: true,
      pedestrianPhaseSec: 26,
    },
    63,
    230,
    9800,
    true
  ),
  makeIntersection(
    'mumbai-bkc',
    'mum-int-diamond',
    'node/5510240',
    'Bharat Diamond Bourse Junction',
    'Bandra-Kurla Complex',
    'signalized',
    [72.8612, 19.0648],
    ['mum-bkc-main', 'mum-gblock-ring'],
    {
      cycleLengthSec: 95,
      greenSplitPercent: 52,
      transitSignalPriority: true,
      pedestrianPhaseSec: 28,
    },
    46,
    155,
    11400,
    true
  ),
  makeIntersection(
    'mumbai-bkc',
    'mum-int-bharatnagar',
    'node/5510299',
    'MTNL / Bharat Nagar Junction',
    'BKC East',
    'signalized',
    [72.8712, 19.0672],
    ['mum-bkc-main', 'mum-gblock-ring', 'mum-bkc-connector'],
    {
      cycleLengthSec: 105,
      greenSplitPercent: 48,
      transitSignalPriority: false,
      pedestrianPhaseSec: 24,
    },
    52,
    175,
    7600,
    true
  ),

  // New Delhi
  makeIntersection(
    'delhi-central',
    'del-int-ito',
    'node/881041',
    'ITO Junction (BSZ Marg & Vikas Marg)',
    'ITO',
    'signalized',
    [77.2414, 28.6282],
    ['del-bsz-marg', 'del-tilak-marg'],
    {
      cycleLengthSec: 130,
      greenSplitPercent: 48,
      transitSignalPriority: false,
      pedestrianPhaseSec: 24,
    },
    72,
    270,
    6800,
    true
  ),
  makeIntersection(
    'delhi-central',
    'del-int-mandihouse',
    'node/881088',
    'Mandi House Roundabout',
    'Central Delhi',
    'roundabout',
    [77.2342, 28.6262],
    ['del-barakhamba', 'del-tilak-marg'],
    {
      cycleLengthSec: 105,
      greenSplitPercent: 52,
      transitSignalPriority: true,
      pedestrianPhaseSec: 22,
    },
    49,
    160,
    5400,
    true
  ),
  makeIntersection(
    'delhi-central',
    'del-int-cp-barakhamba',
    'node/881112',
    'Connaught Place & Barakhamba Radial',
    'Connaught Place',
    'signalized',
    [77.2226, 28.6316],
    ['del-cp-outer', 'del-barakhamba'],
    {
      cycleLengthSec: 100,
      greenSplitPercent: 50,
      transitSignalPriority: true,
      pedestrianPhaseSec: 26,
    },
    46,
    145,
    9100,
    true
  ),

  // Chennai
  makeIntersection(
    'chennai-central',
    'chn-int-nandanam',
    'node/811041',
    'Nandanam Junction (Anna Salai)',
    'Nandanam',
    'signalized',
    [80.2448, 13.0384],
    ['chn-anna-salai'],
    {
      cycleLengthSec: 110,
      greenSplitPercent: 52,
      transitSignalPriority: true,
      pedestrianPhaseSec: 22,
    },
    52,
    180,
    5100,
    true
  ),
  makeIntersection(
    'chennai-central',
    'chn-int-panagal',
    'node/811088',
    'Panagal Park / Usman Rd Junction',
    'T. Nagar',
    'signalized',
    [80.2336, 13.0412],
    ['chn-usman-rd'],
    {
      cycleLengthSec: 95,
      greenSplitPercent: 48,
      transitSignalPriority: false,
      pedestrianPhaseSec: 28,
    },
    58,
    195,
    9400,
    true
  ),

  // Pune
  makeIntersection(
    'pune-central',
    'pun-int-goodluck',
    'node/911041',
    'Goodluck Chowk (FC Rd)',
    'Deccan Gymkhana',
    'signalized',
    [73.8404, 18.5154],
    ['pun-fc-road', 'pun-jm-road'],
    {
      cycleLengthSec: 95,
      greenSplitPercent: 52,
      transitSignalPriority: false,
      pedestrianPhaseSec: 24,
    },
    46,
    155,
    6800,
    true
  ),
  makeIntersection(
    'pune-central',
    'pun-int-university',
    'node/911088',
    'Savitribai Phule University Chowk',
    'Shivajinagar',
    'grade_separated',
    [73.8286, 18.5418],
    ['pun-university-rd'],
    {
      cycleLengthSec: 120,
      greenSplitPercent: 48,
      transitSignalPriority: true,
      pedestrianPhaseSec: 22,
    },
    64,
    235,
    5200,
    true
  ),
];
