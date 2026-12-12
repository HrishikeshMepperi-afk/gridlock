import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';

describe('API v1 Route Contracts & Validation', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/cities returns paginated Indian city metadata including Hyderabad', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/cities?limit=10&offset=0',
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThan(0);
    expect(body.data[0].name).toBe('Hyderabad');
    expect(body.meta.pagination.limit).toBe(10);
  });

  it('validates UUID params and returns 400 VALIDATION_ERROR on malformed IDs', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/projects/not-a-uuid',
    });

    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details[0].field).toBe('projectId');
  });

  it('validates bbox query on GET /api/v1/roads', async () => {
    const invalidRes = await app.inject({
      method: 'GET',
      url: '/api/v1/roads?bbox=invalid-box',
    });
    expect(invalidRes.statusCode).toBe(400);
    expect(invalidRes.json().error.code).toBe('VALIDATION_ERROR');

    const validRes = await app.inject({
      method: 'GET',
      url: '/api/v1/roads?bbox=78.34,17.41,78.42,17.46',
    });
    expect([200, 503]).toContain(validRes.statusCode);
    if (validRes.statusCode === 200) {
      expect(validRes.json().success).toBe(true);
    } else {
      expect(validRes.json().error.code).toBe('DATABASE_ERROR');
    }
  });

  it('validates POST /api/v1/projects payload and rejects invalid input with 400', async () => {
    const invalidRes = await app.inject({
      method: 'POST',
      url: '/api/v1/projects',
      payload: { name: 'A' },
    });
    expect(invalidRes.statusCode).toBe(400);
    expect(invalidRes.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('validates POST /api/v1/simulations and POST /api/v1/reports DTO contracts', async () => {
    const invalidSimRes = await app.inject({
      method: 'POST',
      url: '/api/v1/simulations',
      payload: {
        projectId: 'not-a-uuid',
        scenarioId: '22222222-2222-4222-8222-222222222222',
      },
    });
    expect(invalidSimRes.statusCode).toBe(400);
    expect(invalidSimRes.json().error.code).toBe('VALIDATION_ERROR');

    const simRes = await app.inject({
      method: 'POST',
      url: '/api/v1/simulations',
      payload: {
        projectId: '11111111-1111-4111-8111-111111111111',
        scenarioId: '22222222-2222-4222-8222-222222222222',
        timeOfDayMinutes: 570,
      },
    });
    expect([404, 503]).toContain(simRes.statusCode);
    expect(['NOT_FOUND', 'DATABASE_ERROR']).toContain(simRes.json().error.code);

    const reportRes = await app.inject({
      method: 'POST',
      url: '/api/v1/assessments/not-a-uuid/reports',
      payload: {
        title: 'HITEC City DPR Impact Brief',
        format: 'pdf',
      },
    });
    expect(reportRes.statusCode).toBe(400);
    expect(reportRes.json().error.code).toBe('VALIDATION_ERROR');
  });
});
