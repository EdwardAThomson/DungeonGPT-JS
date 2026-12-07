import { describe, it, expect, beforeEach, afterEach, beforeAll } from "vitest";
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { makeEnv } from "./helpers/env";
import { FetchStub } from "./helpers/fetchStub";
import { createAuthKit, validClaims, type AuthKit } from "./helpers/jwt";
import type { Env } from "../src/types";

// GET/PUT /api/marketing: a thin proxy to the hub's /api/me/marketing, through
// the real CORS + requireAuth stack. The hub owns the preference; the Worker
// forwards the caller's JWT, pins the source to dungeongpt.xyz, and passes back
// only { asked, emailOptIn, updatedAt }.

import app from "../src/index";

const ISSUER = "https://auth.test";
const JWKS_URL = `${ISSUER}/auth/v1/.well-known/jwks.json`;
const HUB_URL = "https://hub.test";
const HUB_ENDPOINT = `${HUB_URL}/api/me/marketing`;

let kit: AuthKit;
let fetchStub: FetchStub;

beforeAll(async () => {
  kit = await createAuthKit();
});

beforeEach(() => {
  fetchStub = new FetchStub().install();
  fetchStub.on(JWKS_URL, () => kit.jwks);
});

afterEach(() => {
  fetchStub.restore();
});

async function call(init: RequestInit & { token?: string } = {}) {
  const env: Env = makeEnv({ OCTONION_SUPABASE_URL: ISSUER, HUB_URL });
  const ctx = createExecutionContext();
  const headers: Record<string, string> = {
    Origin: "http://localhost:3000",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  const res = await app.request("/api/marketing", { ...init, headers }, env, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

const token = () => kit.signToken(validClaims(ISSUER, { sub: "marketing-user" }));

describe("/api/marketing", () => {
  it("401s without a token", async () => {
    expect((await call()).status).toBe(401);
  });

  it("GET forwards the caller's JWT and passes back only the documented fields", async () => {
    fetchStub.on(HUB_ENDPOINT, () => ({
      asked: true,
      emailOptIn: true,
      updatedAt: "2026-12-07T12:00:00.000Z",
      extra: "dropped",
    }));
    const t = await token();
    const res = await call({ token: t });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({
      asked: true,
      emailOptIn: true,
      updatedAt: "2026-12-07T12:00:00.000Z",
    });
    const hubReq = fetchStub.requests.find((r) => r.url === HUB_ENDPOINT);
    expect(hubReq?.headers.authorization).toBe(`Bearer ${t}`);
  });

  it("PUT sends the choice with source dungeongpt.xyz", async () => {
    fetchStub.on(HUB_ENDPOINT, () => ({ asked: true, emailOptIn: false, updatedAt: null }));
    const res = await call({
      method: "PUT",
      token: await token(),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emailOptIn: false, source: "spoofed.example" }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ asked: true, emailOptIn: false, updatedAt: null });
    const hubReq = fetchStub.requests.find((r) => r.url === HUB_ENDPOINT);
    expect(hubReq?.method).toBe("PUT");
    expect(hubReq?.json).toEqual({
      emailOptIn: false,
      source: "dungeongpt.xyz",
    });
  });

  it("PUT rejects a body without a boolean emailOptIn", async () => {
    const res = await call({
      method: "PUT",
      token: await token(),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emailOptIn: "yes" }),
    });
    expect(res.status).toBe(400);
    expect(fetchStub.requests.some((r) => r.url === HUB_ENDPOINT)).toBe(false);
  });

  it("502s when the hub fails", async () => {
    fetchStub.on(HUB_ENDPOINT, () => new Response("boom", { status: 500 }));
    const res = await call({ token: await token() });
    expect(res.status).toBe(502);
  });
});
