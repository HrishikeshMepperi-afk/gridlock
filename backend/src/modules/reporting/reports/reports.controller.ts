import type { FastifyReply, FastifyRequest } from 'fastify';
import { parseOrThrow } from '../../../schemas/common.js';
import { sendSuccess } from '../../../utils/response.js';
import {
  assessmentIdParamSchema,
  projectIdParamSchema,
} from '../schemas/assessment.schema.js';
import {
  generateReportBodySchema,
  listReportsQuerySchema,
  reportIdParamSchema,
} from '../schemas/report.schema.js';
import {
  downloadReportById,
  generateReportForAssessment,
  getReportById,
  listProjectReports,
  listReports,
} from './reports.service.js';

export class ReportsController {
  async generateForAssessment(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> {
    const { assessmentId } = parseOrThrow(assessmentIdParamSchema, request.params);
    const body = parseOrThrow(generateReportBodySchema, request.body ?? {});

    const report = await generateReportForAssessment({
      assessmentId,
      format: body.format,
      title: body.title,
    });

    return sendSuccess(reply, report, 201);
  }

  async getById(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { reportId } = parseOrThrow(reportIdParamSchema, request.params);
    const report = await getReportById(reportId);
    return sendSuccess(reply, report, 200);
  }

  async download(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const { reportId } = parseOrThrow(reportIdParamSchema, request.params);
    const artifact = await downloadReportById(reportId);

    reply.header('Content-Type', artifact.mimeType);
    reply.header(
      'Content-Disposition',
      `attachment; filename="${artifact.fileName}"`
    );
    reply.header('Content-Length', artifact.buffer.byteLength);
    return reply.status(200).send(artifact.buffer);
  }

  async listForProject(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> {
    const { projectId } = parseOrThrow(projectIdParamSchema, request.params);
    const query = parseOrThrow(listReportsQuerySchema, request.query);

    const result = await listProjectReports(projectId, {
      limit: query.limit,
      offset: query.offset,
      format: query.format,
      assessmentId: query.assessmentId,
    });

    return sendSuccess(reply, result.items, 200, {
      total: result.total,
      limit: query.limit,
      offset: query.offset,
    });
  }

  async listAll(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
    const query = parseOrThrow(listReportsQuerySchema, request.query);
    const result = await listReports({
      limit: query.limit,
      offset: query.offset,
      projectId: query.projectId,
      assessmentId: query.assessmentId,
      format: query.format,
    });

    return sendSuccess(reply, result.items, 200, {
      total: result.total,
      limit: query.limit,
      offset: query.offset,
    });
  }
}

export const reportsController = new ReportsController();
