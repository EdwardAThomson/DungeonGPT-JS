import { Hono } from 'hono';
import type { Env } from '../types';
import { requireAuth, type AuthVariables } from '../middleware/auth';
import { DEFAULT_HUB_URL } from '../services/hubEntitlements';
import { bearerToken } from '../services/mergedTier';

// GET/PUT /api/marketing — the signed-in player's marketing email preference.
//
// The preference lives on the Octonion hub (one account covers octonion.io and
// every game that signs in through it; octonion-software
// docs/marketing-list.md). This route is a thin proxy: it forwards the caller's
// already-verified hub JWT to the hub's /api/me/marketing, exactly like the
// entitlements read path, so the browser never needs a cross-origin call to
// octonion.io. The source is always recorded as 'dungeongpt.xyz' here.
//
// Shape (both verbs): { asked: boolean, emailOptIn: boolean, updatedAt: string|null }
// PUT body: { emailOptIn: boolean }
// Errors: 400 bad body, 401 no token (requireAuth), 502 hub unreachable/failed.

const HUB_FETCH_TIMEOUT_MS = 5000;

const marketingRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

marketingRoutes.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
});

marketingRoutes.options('*', (c) => c.body(null, 204));

async function callHub(env: Env, jwt: string, init: RequestInit): Promise<Response> {
  const base = (env.HUB_URL || DEFAULT_HUB_URL).replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HUB_FETCH_TIMEOUT_MS);
  try {
    return await fetch(`${base}/api/me/marketing`, {
      ...init,
      headers: {
        ...(init.headers as Record<string, string> | undefined),
        Authorization: `Bearer ${jwt}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Pass a hub answer through, keeping only the documented fields. */
async function relay(c: any, response: Response) {
  if (!response.ok) {
    console.error(`[marketing] hub responded HTTP ${response.status}`);
    return c.json({ error: 'Email preferences are unavailable right now' }, 502);
  }
  const data = (await response.json()) as Record<string, unknown>;
  return c.json({
    asked: data.asked === true,
    emailOptIn: data.emailOptIn === true,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
  });
}

function unavailable(c: any, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`[marketing] hub call failed: ${message}`);
  return c.json({ error: 'Email preferences are unavailable right now' }, 502);
}

marketingRoutes.get('/', requireAuth, async (c) => {
  const jwt = bearerToken(c.req.header('Authorization'));
  if (!c.get('userId') || !jwt) return c.json({ error: 'Sign in required' }, 401);
  try {
    return await relay(c, await callHub(c.env, jwt, { method: 'GET' }));
  } catch (err) {
    return unavailable(c, err);
  }
});

marketingRoutes.put('/', requireAuth, async (c) => {
  const jwt = bearerToken(c.req.header('Authorization'));
  if (!c.get('userId') || !jwt) return c.json({ error: 'Sign in required' }, 401);

  let body: { emailOptIn?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON' }, 400);
  }
  if (typeof body?.emailOptIn !== 'boolean') {
    return c.json({ error: 'emailOptIn must be true or false' }, 400);
  }

  try {
    const response = await callHub(c.env, jwt, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailOptIn: body.emailOptIn, source: 'dungeongpt.xyz' }),
    });
    return await relay(c, response);
  } catch (err) {
    return unavailable(c, err);
  }
});

export { marketingRoutes };
