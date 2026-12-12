import type { FastifyReply, FastifyRequest } from 'fastify';
import { parseOrThrow } from '../../schemas/common.js';
import { sendSuccess } from '../../utils/response.js';
import {
  cityDetailQuerySchema,
  listCitiesQuerySchema,
  listIntersectionsQuerySchema,
  listRoadsQuerySchema,
  networkUuidParamSchema,
} from './network.schema.js';
import {
  getCities,
  getCityById,
  getIntersectionById,
  getIntersections,
  getRoadById,
  getRoads,
} from './network.service.js';

export async function handleListCities(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<FastifyReply> {
  const query = parseOrThrow(listCitiesQuerySchema, request.query);
  const { result, usedFallback } = await getCities(query);

  if (usedFallback) {
    request.log.debug('PostgreSQL unavailable or unseeded; returning foundational city catalog');
  }

  return sendSuccess(reply, result.items, 200, {
    total: result.total,
    limit: query.limit,
    offset: query.offset,
  });
}

export async function handleGetCityById(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<FastifyReply> {
  const { id } = parseOrThrow(networkUuidParamSchema, request.params);
  const query = parseOrThrow(cityDetailQuerySchema, request.query);
  const city = await getCityById(id, query);
  return sendSuccess(reply, city, 200);
}

export async function handleListRoads(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<FastifyReply> {
  const query = parseOrThrow(listRoadsQuerySchema, request.query);
  const result = await getRoads(query);
  return sendSuccess(reply, result.items, 200, {
    total: result.total,
    limit: query.limit,
    offset: query.offset,
  });
}

export async function handleGetRoadById(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<FastifyReply> {
  const { id } = parseOrThrow(networkUuidParamSchema, request.params);
  const road = await getRoadById(id);
  return sendSuccess(reply, road, 200);
}

export async function handleListIntersections(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<FastifyReply> {
  const query = parseOrThrow(listIntersectionsQuerySchema, request.query);
  const result = await getIntersections(query);
  return sendSuccess(reply, result.items, 200, {
    total: result.total,
    limit: query.limit,
    offset: query.offset,
  });
}

export async function handleGetIntersectionById(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<FastifyReply> {
  const { id } = parseOrThrow(networkUuidParamSchema, request.params);
  const intersection = await getIntersectionById(id);
  return sendSuccess(reply, intersection, 200);
}
