import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import * as cityRepository from '../src/repositories/city.repository.js';
import * as networkRepository from '../src/modules/network/network.repository.js';
import {
  SEED_CITIES,
  SEED_INTERSECTIONS,
  SEED_ROADS,
} from '../src/modules/network/network.seed-data.js';
import { seedNetworkData } from '../src/modules/network/network.seeder.js';
import { db } from '../src/db/client.js';
import type { Intersection, Road } from '../src/types/network.js';

const HYD_CITY_ID = '11111111-1111-4111-8111-111111111101';
const MISSING_UUID = '99999999-9999-4999-8999-999999999999';
const ROAD_ID = '22222222-2222-4222-8222-222222222201';
const INTERSECTION_ID = '33333333-3333-4333-8333-333333333301';

const SAMPLE_CITY_DETAIL: cityRepository.CityNetworkDetail = {
  id: HYD_CITY_ID,
  slug: 'hyderabad-hitec',
  name: 'Hyderabad',
  state: 'Telangana',
  country: 'India',
  authorityLabel: 'GHMC · HMDA · Hyderabad Traffic Police',
  availability: 'available',
  centerPoint: { type: 'Point', coordinates: [78.382, 17.442] },
  boundary: {
    type: 'Polygon',
    coordinates: [
      [
        [78.348, 17.418],
        [78.426, 17.418],
        [78.426, 17.468],
        [78.348, 17.468],
        [78.348, 17.418],
      ],
    ],
  },
  defaultZoom: 13.5,
  mappedRoadSegments: 4850,
  bounds: [
    [78.348, 17.418],
    [78.426, 17.468],
  ],
  stats: {
    roadCount: 7,
    intersectionCount: 5,
    projectCount: 1,
  },
  createdAt: '2026-12-12T00:00:00.000Z',
  updatedAt: '2026-12-12T00:00:00.000Z',
};

const SAMPLE_ROAD: Road = {
  id: ROAD_ID,
  cityId: HYD_CITY_ID,
  osmWayId: 'way/7710102',
  name: 'HITEC City Main Road (Cyber Towers – Mindspace)',
  locality: 'HITEC City',
  roadType: 'transit_corridor',
  lanes: 6,
  carriagewayWidthM: 21,
  footpathWidthM: 2.2,
  speedLimitKmh: 50,
  lengthMeters: 2140,
  geometry: {
    type: 'LineString',
    coordinates: [
      [78.3812, 17.4508],
      [78.3788, 17.4452],
      [78.3764, 17.4398],
    ],
  },
  baseVolumeVph: 4460,
  baseSpeedKmh: 15.8,
  baseCongestionScore: 0.92,
  baseComposition: {
    twoWheelerPct: 48,
    carPct: 28,
    autoRickshawPct: 14,
    busPct: 7,
    truckPct: 3,
    cyclistPph: 140,
    pedestrianPph: 3400,
  },
  hasBusRoute: true,
  hasMetroAlignment: true,
  busRidershipDaily: 78400,
  oneWay: false,
  createdAt: '2026-12-12T00:00:00.000Z',
  updatedAt: '2026-12-12T00:00:00.000Z',
};

const SAMPLE_INTERSECTION: Intersection = {
  id: INTERSECTION_ID,
  cityId: HYD_CITY_ID,
  osmNodeId: 'node/992011',
  name: 'Cyber Towers Junction',
  locality: 'HITEC City',
  junctionType: 'signalized',
  geometry: {
    type: 'Point',
    coordinates: [78.3812, 17.4508],
  },
  connectedRoadIds: [ROAD_ID],
  hasTrafficSignal: true,
  signalTiming: {
    cycleLengthSec: 120,
    greenSplitPercent: 50,
    transitSignalPriority: false,
    pedestrianPhaseSec: 22,
  },
  avgDelaySec: 68,
  queueLengthMeters: 245,
  pedestrianVolumePph: 5200,
  hasPedestrianCrossing: true,
  createdAt: '2026-12-12T00:00:00.000Z',
  updatedAt: '2026-12-12T00:00:00.000Z',
};

describe('Network & PostGIS Spatial Endpoints', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('BBOX & Parameter Validation', () => {
    it('rejects out-of-range WGS84 coordinates and inverted bounding boxes', async () => {
      const invalidBoxes = [
        'invalid',
        '200,17.4,78.5,17.5', // lng > 180
        '78.3,-95,78.5,17.5', // lat < -90
        '78.5,17.4,78.3,17.5', // minLng >= maxLng
        '78.3,17.6,78.5,17.4', // minLat >= maxLat
      ];

      for (const bbox of invalidBoxes) {
        for (const path of [
          `/api/v1/roads?bbox=${bbox}`,
          `/api/v1/intersections?bbox=${bbox}`,
          `/api/v1/cities/${HYD_CITY_ID}?bbox=${bbox}`,
        ]) {
          const res = await app.inject({ method: 'GET', url: path });
          expect(res.statusCode).toBe(400);
          expect(res.json().error.code).toBe('VALIDATION_ERROR');
        }
      }
    });

    it('rejects malformed UUIDs for cityId, road id, and intersection id', async () => {
      const resCity = await app.inject({ method: 'GET', url: '/api/v1/cities/bad-id' });
      expect(resCity.statusCode).toBe(400);
      expect(resCity.json().error.code).toBe('VALIDATION_ERROR');

      const resRoadsCity = await app.inject({
        method: 'GET',
        url: '/api/v1/roads?cityId=not-a-uuid',
      });
      expect(resRoadsCity.statusCode).toBe(400);
      expect(resRoadsCity.json().error.code).toBe('VALIDATION_ERROR');

      const resIntersection = await app.inject({
        method: 'GET',
        url: '/api/v1/intersections/not-a-uuid',
      });
      expect(resIntersection.statusCode).toBe(400);
      expect(resIntersection.json().error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /api/v1/cities/:id', () => {
    it('returns city detail with boundary, bounds, and spatial stats', async () => {
      const spy = vi
        .spyOn(cityRepository, 'findCityByIdFromDb')
        .mockResolvedValue({
          ...SAMPLE_CITY_DETAIL,
          bboxFilter: {
            minLng: 78.34,
            minLat: 17.41,
            maxLng: 78.42,
            maxLat: 17.46,
            intersectsCity: true,
          },
        });

      const res = await app.inject({
        method: 'GET',
        url: `/api/v1/cities/${HYD_CITY_ID}?bbox=78.34,17.41,78.42,17.46`,
      });

      expect(res.statusCode).toBe(200);
      expect(spy).toHaveBeenCalledWith(HYD_CITY_ID, {
        minLng: 78.34,
        minLat: 17.41,
        maxLng: 78.42,
        maxLat: 17.46,
      });

      const body = res.json();
      expect(body.success).toBe(true);
      expect(body.meta.apiVersion).toBe('v1');
      expect(body.data.slug).toBe('hyderabad-hitec');
      expect(body.data.boundary.type).toBe('Polygon');
      expect(body.data.stats.roadCount).toBe(7);
      expect(body.data.bboxFilter.intersectsCity).toBe(true);
    });

    it('returns 404 NOT_FOUND when city ID does not exist', async () => {
      vi.spyOn(cityRepository, 'findCityByIdFromDb').mockResolvedValue(null);

      const res = await app.inject({
        method: 'GET',
        url: `/api/v1/cities/${MISSING_UUID}`,
      });

      expect(res.statusCode).toBe(404);
      expect(res.json().success).toBe(false);
      expect(res.json().error.code).toBe('NOT_FOUND');
    });
  });

  describe('GET /api/v1/roads & GET /api/v1/roads/:id', () => {
    it('queries roads with parsed bbox, cityId, locality, and pagination without redundant city lookup', async () => {
      const cityExistsSpy = vi.spyOn(cityRepository, 'cityExistsInDb');
      const listSpy = vi
        .spyOn(networkRepository, 'listRoadsFromDb')
        .mockResolvedValue({ items: [SAMPLE_ROAD], total: 7 });

      const res = await app.inject({
        method: 'GET',
        url: `/api/v1/roads?cityId=${HYD_CITY_ID}&locality=HITEC&roadType=transit_corridor&hasBusRoute=true&bbox=78.34,17.41,78.42,17.46&limit=10&offset=0`,
      });

      expect(res.statusCode).toBe(200);
      expect(cityExistsSpy).not.toHaveBeenCalled();
      expect(listSpy).toHaveBeenCalledWith({
        limit: 10,
        offset: 0,
        cityId: HYD_CITY_ID,
        locality: 'HITEC',
        roadType: 'transit_corridor',
        hasBusRoute: true,
        bbox: {
          minLng: 78.34,
          minLat: 17.41,
          maxLng: 78.42,
          maxLat: 17.46,
        },
      });

      const body = res.json();
      expect(body.success).toBe(true);
      expect(body.data).toHaveLength(1);
      expect(body.data[0].geometry.type).toBe('LineString');
      expect(body.meta.pagination).toEqual({ total: 7, limit: 10, offset: 0 });
    });

    it('returns 404 NOT_FOUND when cityId filter references a nonexistent city', async () => {
      vi.spyOn(networkRepository, 'listRoadsFromDb').mockResolvedValue({
        items: [],
        total: 0,
      });
      vi.spyOn(cityRepository, 'cityExistsInDb').mockResolvedValue(false);

      const res = await app.inject({
        method: 'GET',
        url: `/api/v1/roads?cityId=${MISSING_UUID}`,
      });

      expect(res.statusCode).toBe(404);
      expect(res.json().error.code).toBe('NOT_FOUND');
    });

    it('returns a road by ID or 404 when missing', async () => {
      vi.spyOn(networkRepository, 'findRoadByIdFromDb').mockResolvedValueOnce(SAMPLE_ROAD);
      const okRes = await app.inject({ method: 'GET', url: `/api/v1/roads/${ROAD_ID}` });
      expect(okRes.statusCode).toBe(200);
      expect(okRes.json().data.id).toBe(ROAD_ID);

      vi.spyOn(networkRepository, 'findRoadByIdFromDb').mockResolvedValueOnce(null);
      const missingRes = await app.inject({
        method: 'GET',
        url: `/api/v1/roads/${MISSING_UUID}`,
      });
      expect(missingRes.statusCode).toBe(404);
      expect(missingRes.json().error.code).toBe('NOT_FOUND');
    });
  });

  describe('GET /api/v1/intersections & GET /api/v1/intersections/:id', () => {
    it('queries intersections with parsed bbox, filters, and pagination without redundant city lookup', async () => {
      const cityExistsSpy = vi.spyOn(cityRepository, 'cityExistsInDb');
      const listSpy = vi
        .spyOn(networkRepository, 'listIntersectionsFromDb')
        .mockResolvedValue({ items: [SAMPLE_INTERSECTION], total: 5 });

      const res = await app.inject({
        method: 'GET',
        url: `/api/v1/intersections?cityId=${HYD_CITY_ID}&junctionType=signalized&hasTrafficSignal=true&bbox=78.34,17.41,78.42,17.46&limit=20&offset=0`,
      });

      expect(res.statusCode).toBe(200);
      expect(cityExistsSpy).not.toHaveBeenCalled();
      expect(listSpy).toHaveBeenCalledWith({
        limit: 20,
        offset: 0,
        cityId: HYD_CITY_ID,
        junctionType: 'signalized',
        hasTrafficSignal: true,
        bbox: {
          minLng: 78.34,
          minLat: 17.41,
          maxLng: 78.42,
          maxLat: 17.46,
        },
      });

      const body = res.json();
      expect(body.success).toBe(true);
      expect(body.data[0].geometry.type).toBe('Point');
      expect(body.meta.pagination).toEqual({ total: 5, limit: 20, offset: 0 });
    });

    it('returns an intersection by ID or 404 when missing', async () => {
      vi.spyOn(networkRepository, 'findIntersectionByIdFromDb').mockResolvedValueOnce(
        SAMPLE_INTERSECTION
      );
      const okRes = await app.inject({
        method: 'GET',
        url: `/api/v1/intersections/${INTERSECTION_ID}`,
      });
      expect(okRes.statusCode).toBe(200);
      expect(okRes.json().data.id).toBe(INTERSECTION_ID);

      vi.spyOn(networkRepository, 'findIntersectionByIdFromDb').mockResolvedValueOnce(null);
      const missingRes = await app.inject({
        method: 'GET',
        url: `/api/v1/intersections/${MISSING_UUID}`,
      });
      expect(missingRes.statusCode).toBe(404);
      expect(missingRes.json().error.code).toBe('NOT_FOUND');
    });
  });

  describe('Database Error Handling', () => {
    it('returns 503 DATABASE_ERROR when PostgreSQL/PostGIS is unreachable', async () => {
      vi.spyOn(cityRepository, 'findCityByIdFromDb').mockRejectedValue(
        new Error('connect ECONNREFUSED')
      );

      const res = await app.inject({
        method: 'GET',
        url: `/api/v1/cities/${HYD_CITY_ID}`,
      });

      expect(res.statusCode).toBe(503);
      expect(res.json().success).toBe(false);
      expect(res.json().error.code).toBe('DATABASE_ERROR');
    });
  });

  describe('Network Seed Data & Idempotent Seeder', () => {
    it('contains all 6 Indian cities with boundary polygons and Hyderabad HITEC City, Madhapur, and Gachibowli', () => {
      expect(SEED_CITIES.map((c) => c.slug)).toEqual([
        'hyderabad-hitec',
        'bengaluru-orr',
        'mumbai-bkc',
        'delhi-central',
        'chennai-central',
        'pune-central',
      ]);

      for (const city of SEED_CITIES) {
        expect(city.centerPoint.type).toBe('Point');
        expect(city.boundary.type).toBe('Polygon');
        expect(city.boundary.coordinates[0]).toHaveLength(5);
      }

      const hydLocalities = new Set([
        ...SEED_ROADS.filter((r) => r.citySlug === 'hyderabad-hitec').map((r) => r.locality),
        ...SEED_INTERSECTIONS.filter((i) => i.citySlug === 'hyderabad-hitec').map(
          (i) => i.locality
        ),
      ]);
      expect(hydLocalities.has('HITEC City')).toBe(true);
      expect(hydLocalities.has('Madhapur')).toBe(true);
      expect(hydLocalities.has('Gachibowli')).toBe(true);

      const roadIds = SEED_ROADS.map((r) => r.id);
      expect(new Set(roadIds).size).toBe(roadIds.length);
      const intersectionIds = SEED_INTERSECTIONS.map((i) => i.id);
      expect(new Set(intersectionIds).size).toBe(intersectionIds.length);
    });

    it('skips already-seeded cities, roads, and intersections on repeat runs', async () => {
      const insertSpy = vi.fn();

      const fakeTx = {
        select: () => ({
          from: () => {
            // Return all existing cities, roads, and intersections depending on call order
            const callIdx = fakeSelectCalls++;
            if (callIdx === 0) {
              return Promise.resolve(SEED_CITIES.map((c) => ({ id: c.id, slug: c.slug })));
            }
            if (callIdx === 1) {
              return Promise.resolve(
                SEED_ROADS.map((r) => ({
                  id: r.id,
                  cityId: SEED_CITIES.find((c) => c.slug === r.citySlug)!.id,
                  osmWayId: r.osmWayId,
                }))
              );
            }
            return Promise.resolve(
              SEED_INTERSECTIONS.map((i) => ({
                id: i.id,
                cityId: SEED_CITIES.find((c) => c.slug === i.citySlug)!.id,
                osmNodeId: i.osmNodeId,
              }))
            );
          },
        }),
        insert: insertSpy,
      };
      let fakeSelectCalls = 0;

      vi.spyOn(db, 'transaction').mockImplementation(async (cb) =>
        cb(fakeTx as unknown as Parameters<Parameters<typeof db.transaction>[0]>[0])
      );

      const summary = await seedNetworkData();

      expect(insertSpy).not.toHaveBeenCalled();
      expect(summary).toEqual({
        cities: { inserted: 0, skipped: SEED_CITIES.length },
        roads: { inserted: 0, skipped: SEED_ROADS.length },
        intersections: { inserted: 0, skipped: SEED_INTERSECTIONS.length },
      });
    });
  });
});
