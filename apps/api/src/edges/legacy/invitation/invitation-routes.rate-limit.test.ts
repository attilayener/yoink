import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { okAsync } from 'neverthrow';
import { registerInvitationRoutes } from './invitation-routes.js';
import type { InvitationRoutesDependencies } from './invitation-routes.js';
import type { RateLimitConfig } from '../../../platform/config/schema.js';

const rateLimitConfig: RateLimitConfig = {
  enabled: true,
  globalMax: 100,
  globalTimeWindow: '1 minute',
  ipMax: 100,
  adminLoginMax: 5,
  adminLoginTimeWindow: '15 minutes',
  authLoginMax: 10,
  authLoginTimeWindow: '15 minutes',
  signupMax: 5,
  signupTimeWindow: '1 hour',
  invitationMax: 2,
  invitationTimeWindow: '15 minutes',
};

const buildApp = async () => {
  const app = Fastify();
  await app.register(rateLimit, {
    global: true,
    max: rateLimitConfig.ipMax,
    timeWindow: rateLimitConfig.globalTimeWindow,
    keyGenerator: () => 'test-ip',
  });

  const deps = {
    invitationService: {} as InvitationRoutesDependencies['invitationService'],
    membershipService: {} as InvitationRoutesDependencies['membershipService'],
    organizationService: {
      getOrganization: () => okAsync({ id: 'org-1', name: 'Org' }),
    } as unknown as InvitationRoutesDependencies['organizationService'],
    userService: {} as InvitationRoutesDependencies['userService'],
    validateInvitation: () =>
      okAsync({
        id: '11111111-1111-4111-8111-111111111111',
        code: 'ABCDEFGH',
        email: 'a@example.com',
        organizationId: '22222222-2222-4222-8222-222222222222',
        invitedByUserId: '33333333-3333-4333-8333-333333333333',
        role: 'member',
        expiresAt: '2099-01-01T00:00:00.000Z',
        acceptedAt: null,
        acceptedByUserId: null,
        replacedAt: null,
        revokedAt: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      }),
    acceptInvitation: () =>
      okAsync({
        id: '11111111-1111-4111-8111-111111111111',
        code: 'ABCDEFGH',
        email: 'a@example.com',
        organizationId: '22222222-2222-4222-8222-222222222222',
        invitedByUserId: '33333333-3333-4333-8333-333333333333',
        role: 'member',
        expiresAt: '2099-01-01T00:00:00.000Z',
        acceptedAt: '2026-01-02T00:00:00.000Z',
        acceptedByUserId: '44444444-4444-4444-8444-444444444444',
        replacedAt: null,
        revokedAt: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      }),
    authMiddleware: async () => undefined,
    rateLimitConfig,
  } as unknown as InvitationRoutesDependencies;

  await registerInvitationRoutes(app, deps);
  await app.ready();
  return app;
};

describe('invitation route rate limits', () => {
  it('applies a tight per-IP limit to invitation validation', async () => {
    const app = await buildApp();
    const payload = { code: 'ABCDEFGH' };

    const first = await app.inject({ method: 'POST', url: '/api/invitations/validate', payload });
    const second = await app.inject({ method: 'POST', url: '/api/invitations/validate', payload });
    const third = await app.inject({ method: 'POST', url: '/api/invitations/validate', payload });

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(third.statusCode).toBe(429);
  });
});
