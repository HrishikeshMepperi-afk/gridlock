import { and, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { cities, intersections, roads } from '../../db/schema/core.js';

export interface RoadReferenceInfo {
  id: string;
  cityId: string;
  name: string;
}

export interface IntersectionReferenceInfo {
  id: string;
  cityId: string;
  name: string;
}

/**
 * Port interface isolating the Planning module from Workstream 2 (Road Network & Mapping).
 * Can be backed by direct PostGIS table lookups today or swapped for a NetworkService
 * once Developer 2 finishes implementing the network module.
 */
export interface INetworkReferencePort {
  cityExists(cityId: string): Promise<boolean>;
  findRoadInCity(roadId: string, cityId: string): Promise<RoadReferenceInfo | null>;
  findIntersectionInCity(
    intersectionId: string,
    cityId: string
  ): Promise<IntersectionReferenceInfo | null>;
}

export class DrizzleNetworkReferenceAdapter implements INetworkReferencePort {
  async cityExists(cityId: string): Promise<boolean> {
    const rows = await db
      .select({ id: cities.id })
      .from(cities)
      .where(eq(cities.id, cityId))
      .limit(1);
    return rows.length > 0;
  }

  async findRoadInCity(
    roadId: string,
    cityId: string
  ): Promise<RoadReferenceInfo | null> {
    const rows = await db
      .select({ id: roads.id, cityId: roads.cityId, name: roads.name })
      .from(roads)
      .where(and(eq(roads.id, roadId), eq(roads.cityId, cityId)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findIntersectionInCity(
    intersectionId: string,
    cityId: string
  ): Promise<IntersectionReferenceInfo | null> {
    const rows = await db
      .select({
        id: intersections.id,
        cityId: intersections.cityId,
        name: intersections.name,
      })
      .from(intersections)
      .where(
        and(eq(intersections.id, intersectionId), eq(intersections.cityId, cityId))
      )
      .limit(1);
    return rows[0] ?? null;
  }
}

export const defaultNetworkReferencePort: INetworkReferencePort =
  new DrizzleNetworkReferenceAdapter();
