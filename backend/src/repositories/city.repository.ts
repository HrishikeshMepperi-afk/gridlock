import { and, asc, eq, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/client.js';
import { cities, intersections, planningProjects, roads } from '../db/schema/index.js';
import type { CitySummary } from '../types/project.js';
import type { Coordinate, GeoJsonPoint, GeoJsonPolygon } from '../types/network.js';

export interface CityBboxFilter {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

export interface ListCitiesOptions {
  limit: number;
  offset: number;
  availability?: 'available' | 'sample';
  bbox?: CityBboxFilter;
}

export interface CityNetworkDetail extends CitySummary {
  bounds: [Coordinate, Coordinate] | null;
  stats: {
    roadCount: number;
    intersectionCount: number;
    projectCount: number;
  };
  bboxFilter?: CityBboxFilter & {
    intersectsCity: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
}

function makeEnvelope4326(bbox: CityBboxFilter): SQL {
  return sql`ST_MakeEnvelope(${bbox.minLng}, ${bbox.minLat}, ${bbox.maxLng}, ${bbox.maxLat}, 4326)`;
}

function mapAvailability(val: string): 'available' | 'sample' {
  return val === 'available' ? 'available' : 'sample';
}

/**
 * Queries cities with PostGIS GeoJSON projection and optional bounding-box / availability filters.
 */
export async function listCitiesWithTotalFromDb(
  options: ListCitiesOptions
): Promise<PaginatedResult<CitySummary>> {
  const conditions: SQL[] = [];

  if (options.availability) {
    conditions.push(eq(cities.availability, options.availability));
  }

  if (options.bbox) {
    const envelope = makeEnvelope4326(options.bbox);
    conditions.push(
      sql`(${cities.centerPoint} && ${envelope} OR (${cities.boundary} IS NOT NULL AND ST_Intersects(${cities.boundary}, ${envelope})))`
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select({
      id: cities.id,
      slug: cities.slug,
      name: cities.name,
      state: cities.state,
      country: cities.country,
      authorityLabel: cities.authorityLabel,
      availability: cities.availability,
      centerGeoJson: sql<string>`ST_AsGeoJSON(${cities.centerPoint})`,
      boundaryGeoJson: sql<string | null>`ST_AsGeoJSON(${cities.boundary})`,
      defaultZoom: cities.defaultZoom,
      mappedRoadSegments: cities.mappedRoadSegments,
      totalCount: sql<number>`COUNT(*) OVER()::int`,
    })
    .from(cities)
    .where(whereClause)
    .orderBy(
      sql`CASE WHEN ${cities.slug} = 'hyderabad-hitec' THEN 0 ELSE 1 END`,
      asc(cities.name),
      asc(cities.id)
    )
    .limit(options.limit)
    .offset(options.offset);

  let total = rows[0]?.totalCount ?? 0;
  if (rows.length === 0 && options.offset > 0) {
    const countRows = await db
      .select({ totalCount: sql<number>`COUNT(*)::int` })
      .from(cities)
      .where(whereClause);
    total = countRows[0]?.totalCount ?? 0;
  }

  const items: CitySummary[] = rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    state: row.state,
    country: row.country,
    authorityLabel: row.authorityLabel,
    availability: mapAvailability(row.availability),
    centerPoint: JSON.parse(row.centerGeoJson) as GeoJsonPoint,
    boundary: row.boundaryGeoJson
      ? (JSON.parse(row.boundaryGeoJson) as GeoJsonPolygon)
      : null,
    defaultZoom: row.defaultZoom,
    mappedRoadSegments: row.mappedRoadSegments,
  }));

  return { items, total };
}

/**
 * Backwards-compatible city listing helper used by existing callers.
 */
export async function listCitiesFromDb(
  limit: number,
  offset: number
): Promise<CitySummary[]> {
  const { items } = await listCitiesWithTotalFromDb({ limit, offset });
  return items;
}

/**
 * Checks whether a city exists by UUID without loading geometry payloads.
 */
export async function cityExistsInDb(cityId: string): Promise<boolean> {
  const rows = await db
    .select({ id: cities.id })
    .from(cities)
    .where(eq(cities.id, cityId))
    .limit(1);
  return rows.length > 0;
}

/**
 * Retrieves a single city by ID with PostGIS boundary, bounding box extent,
 * and lightweight spatial relationship counts (no bulk geometry loading).
 */
export async function findCityByIdFromDb(
  cityId: string,
  bbox?: CityBboxFilter
): Promise<CityNetworkDetail | null> {
  const envelope = bbox ? makeEnvelope4326(bbox) : null;

  const cityRows = await db
    .select({
      id: cities.id,
      slug: cities.slug,
      name: cities.name,
      state: cities.state,
      country: cities.country,
      authorityLabel: cities.authorityLabel,
      availability: cities.availability,
      centerGeoJson: sql<string>`ST_AsGeoJSON(${cities.centerPoint})`,
      boundaryGeoJson: sql<string | null>`ST_AsGeoJSON(${cities.boundary})`,
      defaultZoom: cities.defaultZoom,
      mappedRoadSegments: cities.mappedRoadSegments,
      minLng: sql<number | null>`ST_XMin(${cities.boundary})`,
      minLat: sql<number | null>`ST_YMin(${cities.boundary})`,
      maxLng: sql<number | null>`ST_XMax(${cities.boundary})`,
      maxLat: sql<number | null>`ST_YMax(${cities.boundary})`,
      intersectsBbox: envelope
        ? sql<boolean>`ST_Intersects(COALESCE(${cities.boundary}, ${cities.centerPoint}), ${envelope})`
        : sql<boolean>`true`,
      createdAt: cities.createdAt,
      updatedAt: cities.updatedAt,
    })
    .from(cities)
    .where(eq(cities.id, cityId))
    .limit(1);

  const city = cityRows[0];
  if (!city) {
    return null;
  }

  const roadWhere = envelope
    ? and(eq(roads.cityId, cityId), sql`ST_Intersects(${roads.geometry}, ${envelope})`)
    : eq(roads.cityId, cityId);

  const intersectionWhere = envelope
    ? and(
        eq(intersections.cityId, cityId),
        sql`ST_Intersects(${intersections.geometry}, ${envelope})`
      )
    : eq(intersections.cityId, cityId);

  const [roadStatsRows, intersectionStatsRows, projectStatsRows] = await Promise.all([
    db
      .select({
        count: sql<number>`COUNT(*)::int`,
        extMinLng: sql<number | null>`ST_XMin(ST_Extent(${roads.geometry}))`,
        extMinLat: sql<number | null>`ST_YMin(ST_Extent(${roads.geometry}))`,
        extMaxLng: sql<number | null>`ST_XMax(ST_Extent(${roads.geometry}))`,
        extMaxLat: sql<number | null>`ST_YMax(ST_Extent(${roads.geometry}))`,
      })
      .from(roads)
      .where(roadWhere),
    db
      .select({ count: sql<number>`COUNT(*)::int` })
      .from(intersections)
      .where(intersectionWhere),
    db
      .select({ count: sql<number>`COUNT(*)::int` })
      .from(planningProjects)
      .where(eq(planningProjects.cityId, cityId)),
  ]);

  const roadStats = roadStatsRows[0];
  let bounds: [Coordinate, Coordinate] | null = null;
  if (
    city.minLng !== null &&
    city.minLat !== null &&
    city.maxLng !== null &&
    city.maxLat !== null
  ) {
    bounds = [
      [city.minLng, city.minLat],
      [city.maxLng, city.maxLat],
    ];
  } else if (
    roadStats &&
    roadStats.extMinLng !== null &&
    roadStats.extMinLat !== null &&
    roadStats.extMaxLng !== null &&
    roadStats.extMaxLat !== null
  ) {
    bounds = [
      [roadStats.extMinLng, roadStats.extMinLat],
      [roadStats.extMaxLng, roadStats.extMaxLat],
    ];
  }

  return {
    id: city.id,
    slug: city.slug,
    name: city.name,
    state: city.state,
    country: city.country,
    authorityLabel: city.authorityLabel,
    availability: mapAvailability(city.availability),
    centerPoint: JSON.parse(city.centerGeoJson) as GeoJsonPoint,
    boundary: city.boundaryGeoJson
      ? (JSON.parse(city.boundaryGeoJson) as GeoJsonPolygon)
      : null,
    defaultZoom: city.defaultZoom,
    mappedRoadSegments: city.mappedRoadSegments,
    bounds,
    stats: {
      roadCount: roadStats?.count ?? 0,
      intersectionCount: intersectionStatsRows[0]?.count ?? 0,
      projectCount: projectStatsRows[0]?.count ?? 0,
    },
    ...(bbox
      ? {
          bboxFilter: {
            ...bbox,
            intersectsCity: Boolean(city.intersectsBbox),
          },
        }
      : {}),
    createdAt: city.createdAt.toISOString(),
    updatedAt: city.updatedAt.toISOString(),
  };
}
