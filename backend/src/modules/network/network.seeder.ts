import { pathToFileURL } from 'node:url';
import { eq, sql } from 'drizzle-orm';
import { closeDatabasePool, db } from '../../db/client.js';
import { cities, intersections, roads } from '../../db/schema/index.js';
import { logger } from '../../config/logger.js';
import {
  SEED_CITIES,
  SEED_INTERSECTIONS,
  SEED_ROADS,
  type SeedCityDefinition,
  type SeedIntersectionDefinition,
  type SeedRoadDefinition,
} from './network.seed-data.js';

export interface SeedEntityCounts {
  inserted: number;
  skipped: number;
}

export interface NetworkSeedSummary {
  cities: SeedEntityCounts;
  roads: SeedEntityCounts;
  intersections: SeedEntityCounts;
}

export interface SeedNetworkOptions {
  /** Seed only `cities` records (default: true, also seeds project corridors & junctions). */
  includeCorridors?: boolean;
}

function geomFromGeoJsonSql(geojson: unknown) {
  return sql`ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(geojson)}), 4326)`;
}

/**
 * Repeatable, idempotent PostGIS seeder for Gridlock Indian cities and initial
 * project road corridors / intersections (Hyderabad HITEC City, Madhapur, Gachibowli,
 * Bengaluru, Mumbai, New Delhi, Chennai, Pune).
 */
export async function seedNetworkData(
  options: SeedNetworkOptions = {}
): Promise<NetworkSeedSummary> {
  const includeCorridors = options.includeCorridors ?? true;
  const summary: NetworkSeedSummary = {
    cities: { inserted: 0, skipped: 0 },
    roads: { inserted: 0, skipped: 0 },
    intersections: { inserted: 0, skipped: 0 },
  };

  await db.transaction(async (tx) => {
    const existingCities = await tx
      .select({ id: cities.id, slug: cities.slug })
      .from(cities);

    const cityIdBySlug = new Map<string, string>();
    for (const row of existingCities) {
      cityIdBySlug.set(row.slug, row.id);
    }

    for (const city of SEED_CITIES as SeedCityDefinition[]) {
      const existingId = cityIdBySlug.get(city.slug);
      if (existingId) {
        summary.cities.skipped += 1;
        continue;
      }

      const inserted = await tx
        .insert(cities)
        .values({
          id: city.id,
          slug: city.slug,
          name: city.name,
          state: city.state,
          country: city.country,
          authorityLabel: city.authorityLabel,
          availability: city.availability,
          centerPoint: geomFromGeoJsonSql(city.centerPoint) as unknown as string,
          boundary: geomFromGeoJsonSql(city.boundary) as unknown as string,
          defaultZoom: city.defaultZoom,
          mappedRoadSegments: city.mappedRoadSegments,
        })
        .onConflictDoNothing({ target: cities.slug })
        .returning({ id: cities.id, slug: cities.slug });

      if (inserted[0]) {
        cityIdBySlug.set(inserted[0].slug, inserted[0].id);
        summary.cities.inserted += 1;
      } else {
        const refetched = await tx
          .select({ id: cities.id })
          .from(cities)
          .where(eq(cities.slug, city.slug))
          .limit(1);
        if (refetched[0]) {
          cityIdBySlug.set(city.slug, refetched[0].id);
        }
        summary.cities.skipped += 1;
      }
    }

    if (!includeCorridors) {
      return;
    }

    const existingRoads = await tx
      .select({
        id: roads.id,
        cityId: roads.cityId,
        osmWayId: roads.osmWayId,
      })
      .from(roads);

    const roadIdByCityOsm = new Map<string, string>();
    for (const row of existingRoads) {
      roadIdByCityOsm.set(`${row.cityId}:${row.osmWayId}`, row.id);
    }

    const roadIdByKey = new Map<string, string>();

    for (const road of SEED_ROADS as SeedRoadDefinition[]) {
      const cityId = cityIdBySlug.get(road.citySlug);
      if (!cityId) continue;

      const lookupKey = `${cityId}:${road.osmWayId}`;
      const existingRoadId = roadIdByCityOsm.get(lookupKey);
      if (existingRoadId) {
        roadIdByKey.set(road.key, existingRoadId);
        summary.roads.skipped += 1;
        continue;
      }

      const inserted = await tx
        .insert(roads)
        .values({
          id: road.id,
          cityId,
          osmWayId: road.osmWayId,
          name: road.name,
          locality: road.locality,
          roadType: road.roadType,
          lanes: road.lanes,
          carriagewayWidthM: road.carriagewayWidthM,
          footpathWidthM: road.footpathWidthM,
          speedLimitKmh: road.speedLimitKmh,
          lengthMeters: road.lengthMeters,
          geometry: geomFromGeoJsonSql(road.geometry) as unknown as string,
          baseVolumeVph: road.baseVolumeVph,
          baseSpeedKmh: road.baseSpeedKmh,
          baseCongestionScore: road.baseCongestionScore,
          baseComposition: road.baseComposition,
          hasBusRoute: road.hasBusRoute,
          hasMetroAlignment: road.hasMetroAlignment,
          busRidershipDaily: road.busRidershipDaily,
          oneWay: road.oneWay,
          metadata: road.metadata,
        })
        .onConflictDoNothing({ target: roads.id })
        .returning({ id: roads.id });

      if (inserted[0]) {
        roadIdByCityOsm.set(lookupKey, inserted[0].id);
        roadIdByKey.set(road.key, inserted[0].id);
        summary.roads.inserted += 1;
      } else {
        roadIdByKey.set(road.key, road.id);
        summary.roads.skipped += 1;
      }
    }

    const existingIntersections = await tx
      .select({
        id: intersections.id,
        cityId: intersections.cityId,
        osmNodeId: intersections.osmNodeId,
      })
      .from(intersections);

    const intersectionIdByCityOsm = new Map<string, string>();
    for (const row of existingIntersections) {
      intersectionIdByCityOsm.set(`${row.cityId}:${row.osmNodeId}`, row.id);
    }

    for (const intersection of SEED_INTERSECTIONS as SeedIntersectionDefinition[]) {
      const cityId = cityIdBySlug.get(intersection.citySlug);
      if (!cityId) continue;

      const lookupKey = `${cityId}:${intersection.osmNodeId}`;
      if (intersectionIdByCityOsm.has(lookupKey)) {
        summary.intersections.skipped += 1;
        continue;
      }

      const connectedRoadIds = intersection.connectedRoadKeys
        .map((roadKey) => roadIdByKey.get(roadKey))
        .filter((id): id is string => Boolean(id));

      const inserted = await tx
        .insert(intersections)
        .values({
          id: intersection.id,
          cityId,
          osmNodeId: intersection.osmNodeId,
          name: intersection.name,
          locality: intersection.locality,
          junctionType: intersection.junctionType,
          geometry: geomFromGeoJsonSql(intersection.geometry) as unknown as string,
          connectedRoadIds,
          hasTrafficSignal: intersection.hasTrafficSignal,
          signalTiming: intersection.signalTiming,
          avgDelaySec: intersection.avgDelaySec,
          queueLengthMeters: intersection.queueLengthMeters,
          pedestrianVolumePph: intersection.pedestrianVolumePph,
          hasPedestrianCrossing: intersection.hasPedestrianCrossing,
        })
        .onConflictDoNothing({ target: intersections.id })
        .returning({ id: intersections.id });

      if (inserted[0]) {
        intersectionIdByCityOsm.set(lookupKey, inserted[0].id);
        summary.intersections.inserted += 1;
      } else {
        summary.intersections.skipped += 1;
      }
    }
  });

  return summary;
}

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  seedNetworkData()
    .then(async (summary) => {
      logger.info({ summary }, 'Network seed completed');
      await closeDatabasePool();
    })
    .catch(async (err) => {
      logger.error({ err }, 'Network seed failed');
      await closeDatabasePool();
      process.exit(1);
    });
}
