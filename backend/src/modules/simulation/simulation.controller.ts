import type { FastifyReply, FastifyRequest } from 'fastify';
import { parseOrThrow } from '../../schemas/common.js';
import { triggerSimulationBodySchema } from '../../schemas/planning.schema.js';
import { sendSuccess } from '../../utils/response.js';
import { triggerSimulation } from './simulation.service.js';

export async function handleTriggerSimulation(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<FastifyReply> {
  const dto = parseOrThrow(triggerSimulationBodySchema, request.body);
  const simulation = await triggerSimulation(dto);
  return sendSuccess(reply, simulation, 202);
}
