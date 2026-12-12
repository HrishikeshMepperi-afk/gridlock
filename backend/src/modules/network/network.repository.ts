import { and, asc, eq, ilike, sql, type SQL } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { intersections, roads } from '../../db/schema/index.js';
import type {
  GeoJsonLineString,
  GeoJsonPoint,
  Intersection,
  JunctionType,
  Road,
  RoadType,
} from '../../types/network.js';
import type { BoundingBox } from './network.schema.js';
import type { PaginatedResult } from '../../repositories/city.repository.js';

export interface ListRoadsFilter {
  limit: number;
  offset: number;
  cityId?: string;
  locality?: string;
  roadType?: RoadType;
  hasBusRoute?: boolean;
  hasMetroAlignment?: boolean;
  bbox?: BoundingBox;
}

export interface ListIntersectionsFilter {
  limit: number;
  offset: number;
  cityId?: string;
  locality?: string;
  junctionType?: JunctionType;
  hasTrafficSignal?: boolean;
  bbox?: BoundingBox;
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function makeEnvelope4326(bbox: BoundingBox): SQL {
  return sql`ST_MakeEnvelope(${bbox.minLng}, ${bbox.minLat}, ${bbox.maxLng}, ${bbox.maxLat}, 4326)`;
}

async function resolveTotalCount(
  rows: Array<{ totalCount: number }>,
  offset: number,
  fallbackCountQuery: () => Promise<Array<{ totalCount: number }>>
): Promise<number> {
  if (rows.length > 0) {
    return rows[0].totalCount;
  }
  if (offset > 0) {
    const countRows = await fallbackCountQuery();
    return countRows[0]?.totalCount ?? 0;
  }
  return 0;
}

const VALID_ROAD_TYPES: ReadonlySet<string> = new Set<RoadType>([
  'arterial',
  'ring_road',
  'boulevard',
  'flyover',
  'collector',
  'transit_corridor',
  'local',
]);

const VALID_JUNCTION_TYPES: ReadonlySet<string> = new Set<JunctionType>([
  'signalized',
  'roundabout',
  'grade_separated',
  'unsignalized',
]);

function mapRoadRow(row: {
  id: string;
  cityId: string;
  osmWayId: string;
  name: string;
  locality: string;
  roadType: string;
  lanes: number;
  carriagewayWidthM: number;
  footpathWidthM: number;
  speedLimitKmh: number;
  lengthMeters: number;
  geometryGeoJson: string;
  baseVolumeVph: number;
  baseSpeedKmh: number;
  baseCongestionScore: number;
  baseComposition: Road['baseComposition'];
  hasBusRoute: boolean;
  hasMetroAlignment: boolean;
  busRidershipDaily: number;
  oneWay: boolean;
  createdAt: Date;
  updatedAt: Date;
}): Road {
  const roadType: RoadType = VALID_ROAD_TYPES.has(row.roadType)
    ? (row.roadType as RoadType)
    : 'arterial';

  return {
    id: row.id,
    cityId: row.cityId,
    osmWayId: row.osmWayId,
    name: row.name,
    locality: row.locality,
    roadType,
    lanes: row.lanes,
    carriagewayWidthM: row.carriagewayWidthM,
    footpathWidthM: row.footpathWidthM,
    speedLimitKmh: row.speedLimitKmh,
    lengthMeters: row.lengthMeters,
    geometry: JSON.parse(row.geometryGeoJson) as GeoJsonLineString,
    baseVolumeVph: row.baseVolumeVph,
    baseSpeedKmh: row.baseSpeedKmh,
    baseCongestionScore: row.baseCongestionScore,
    baseComposition: row.baseComposition,
    hasBusRoute: row.hasBusRoute,
    hasMetroAlignment: row.hasMetroAlignment,
    busRidershipDaily: row.busRidershipDaily,
    oneWay: row.oneWay,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapIntersectionRow(row: {
  id: string;
  cityId: string;
  osmNodeId: string;
  name: string;
  locality: string;
  junctionType: string;
  geometryGeoJson: string;
  connectedRoadIds: string[];
  hasTrafficSignal: boolean;
  signalTiming: Intersection['signalTiming'];
  avgDelaySec: number;
  queueLengthMeters: number;
  pedestrianVolumePph: number;
  hasPedestrianCrossing: boolean;
  createdAt: Date;
  updatedAt: Date;
}): Intersection {
  const junctionType: JunctionType = VALID_JUNCTION_TYPES.has(row.junctionType)
    ? (row.junctionType as JunctionType)
    : 'signalized';

  return {
    id: row.id,
    cityId: row.cityId,
    osmNodeId: row.osmNodeId,
    name: row.name,
    locality: row.locality,
    junctionType,
    geometry: JSON.parse(row.geometryGeoJson) as GeoJsonPoint,
    connectedRoadIds: row.connectedRoadIds,
    hasTrafficSignal: row.hasTrafficSignal,
    signalTiming: row.signalTiming,
    avgDelaySec: row.avgDelaySec,
    queueLengthMeters: row.queueLengthMeters,
    pedestrianVolumePph: row.pedestrianVolumePph,
    hasPedestrianCrossing: row.hasPedestrianCrossing,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const roadSelectFields = {
  id: roads.id,
  cityId: roads.cityId,
  osmWayId: roads.osmWayId,
  name: roads.name,
  locality: roads.locality,
  roadType: roads.roadType,
  lanes: roads.lanes,
  carriagewayWidthM: roads.carriagewayWidthM,
  footpathWidthM: roads.footpathWidthM,
  speedLimitKmh: roads.speedLimitKmh,
  lengthMeters: roads.lengthMeters,
  geometryGeoJson: sql<string>`ST_AsGeoJSON(${roads.geometry})`,
  baseVolumeVph: roads.baseVolumeVph,
  baseSpeedKmh: roads.baseSpeedKmh,
  baseCongestionScore: roads.baseCongestionScore,
  baseComposition: roads.baseComposition,
  hasBusRoute: roads.hasBusRoute,
  hasMetroAlignment: roads.hasMetroAlignment,
  busRidershipDaily: roads.busRidershipDaily,
  oneWay: roads.oneWay,
  createdAt: roads.createdAt,
  updatedAt: roads.updatedAt,
};

const intersectionSelectFields = {
  id: intersections.id,
  cityId: intersections.cityId,
  osmNodeId: intersections.osmNodeId,
  name: intersections.name,
  locality: intersections.locality,
  junctionType: intersections.junctionType,
  geometryGeoJson: sql<string>`ST_AsGeoJSON(${intersections.geometry})`,
  connectedRoadIds: intersections.connectedRoadIds,
  hasTrafficSignal: intersections.hasTrafficSignal,
  signalTiming: intersections.signalTiming,
  avgDelaySec: intersections.avgDelaySec,
  queueLengthMeters: intersections.queueLengthMeters,
  pedestrianVolumePph: intersections.pedestrianVolumePph,
  hasPedestrianCrossing: intersections.hasPedestrianCrossing,
  createdAt: intersections.createdAt,
  updatedAt: intersections.updatedAt,
};

/**
 * Lists roads using PostGIS GIST-indexed bounding-box intersection and relational filters.
 * Skips non-DTO `metadata` JSONB to avoid unnecessary payload overhead.
 */
export async function listRoadsFromDb(
  filter: ListRoadsFilter
): Promise<PaginatedResult<Road>> {
  const conditions: SQL[] = [];

  if (filter.cityId) {
    conditions.push(eq(roads.cityId, filter.cityId));
  }
  if (filter.locality) {
    conditions.push(ilike(roads.locality, `%${escapeLikePattern(filter.locality)}%`));
  }
  if (filter.roadType) {
    conditions.push(eq(roads.roadType, filter.roadType));
  }
  if (filter.hasBusRoute !== undefined) {
    conditions.push(eq(roads.hasBusRoute, filter.hasBusRoute));
  }
  if (filter.hasMetroAlignment !== undefined) {
    conditions.push(eq(roads.hasMetroAlignment, filter.hasMetroAlignment));
  }
  if (filter.bbox) {
    conditions.push(sql`ST_Intersects(${roads.geometry}, ${makeEnvelope4326(filter.bbox)})`);
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select({
      ...roadSelectFields,
      totalCount: sql<number>`COUNT(*) OVER()::int`,
    })
    .from(roads)
    .where(whereClause)
    .orderBy(asc(roads.name), asc(roads.id))
    .limit(filter.limit)
    .offset(filter.offset);

  const total = await resolveTotalCount(rows, filter.offset, () =>
    db
      .select({ totalCount: sql<number>`COUNT(*)::int` })
      .from(roads)
      .where(whereClause)
  );

  return {
    items: rows.map(mapRoadRow),
    total,
  };
}

/**
 * Retrieves a single road segment by UUID.
 */
export async function findRoadByIdFromDb(roadId: string): Promise<Road | null> {
  const rows = await db
    .select(roadSelectFields)
    .from(roads)
    .where(eq(roads.id, roadId))
    .limit(1);

  const row = rows[0];
  return row ? mapRoadRow(row) : null;
}

/**
 * Lists intersections using PostGIS GIST-indexed bounding-box intersection and relational filters.
 */
export async function listIntersectionsFromDb(
  filter: ListIntersectionsFilter
): Promise<PaginatedResult<Intersection>> {
  const conditions: SQL[] = [];

  if (filter.cityId) {
    conditions.push(eq(intersections.cityId, filter.cityId));
  }
  if (filter.locality) {
    conditions.push(
      ilike(intersections.locality, `%${escapeLikePattern(filter.locality)}%`)
    );
  }
  if (filter.junctionType) {
    conditions.push(eq(intersections.junctionType, filter.junctionType));
  }
  if (filter.hasTrafficSignal !== undefined) {
    conditions.push(eq(intersections.hasTrafficSignal, filter.hasTrafficSignal));
  }
  if (filter.bbox) {
    conditions.push(
      sql`ST_Intersects(${intersections.geometry}, ${makeEnvelope4326(filter.bbox)})`
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select({
      ...intersectionSelectFields,
      totalCount: sql<number>`COUNT(*) OVER()::int`,
    })
    .from(intersections)
    .where(whereClause)
    .orderBy(asc(intersections.name), asc(intersections.id))
    .limit(filter.limit)
    .offset(filter.offset);

  const total = await resolveTotalCount(rows, filter.offset, () =>
    db
      .select({ totalCount: sql<number>`COUNT(*)::int` })
      .from(intersections)
      .where(whereClause)
  );

  return {
    items: rows.map(mapIntersectionRow),
    total,
  };
}

/**
 * Retrieves a single intersection by UUID.
 */
export async function findIntersectionByIdFromDb(
  intersectionId: string
): Promise<Intersection | null> {
  const rows = await db
    .select(intersectionSelectFields)
    .from(intersections)
    .where(eq(intersections.id, intersectionId))
    .limit(1);

  const row = rows[0];
  return row ? mapIntersectionRow(row) : null;
}
