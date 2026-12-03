import { afterEach, describe, expect, it, vi } from "vitest";

import {
  limitCheckout,
  limitWebhook,
  rateLimitFailureReason,
  resolveRateLimitMode,
  retryAfterSeconds,
  type RateLimitResult,
} from "@/lib/ratelimit";

describe("resolveRateLimitMode", () => {
  it("cierra login, admin verify, checkout y mock en producción", () => {
    for (const flow of [
      "login",
      "admin-verify",
      "checkout",
      "mock-payment",
    ] as const) {
      expect(resolveRateLimitMode(flow, { nodeEnv: "production" })).toBe(
        "closed",
      );
    }
  });

  it("cierra esos flujos cuando VERCEL_ENV es production", () => {
    expect(
      resolveRateLimitMode("checkout", { vercelEnv: "production" }),
    ).toBe("closed");
  });

  it("mantiene el webhook fail-open también en producción", () => {
    expect(resolveRateLimitMode("webhook", { nodeEnv: "production" })).toBe(
      "open",
    );
  });

  it("en desarrollo/test los flujos críticos son fail-open", () => {
    for (const flow of ["login", "admin-verify", "checkout"] as const) {
      expect(resolveRateLimitMode(flow, { nodeEnv: "development" })).toBe(
        "open",
      );
      expect(resolveRateLimitMode(flow, { nodeEnv: "test" })).toBe("open");
    }
  });
});

describe("RateLimitResult failures", () => {
  it("distingue límite alcanzado de limitador no disponible", () => {
    const limited: RateLimitResult = {
      success: false,
      limit: 5,
      remaining: 0,
      reset: 0,
      reason: "limited",
    };
    const unavailable: RateLimitResult = {
      success: false,
      limit: 0,
      remaining: 0,
      reset: 0,
      reason: "unavailable",
    };

    expect(limited.reason).toBe("limited");
    expect(unavailable.reason).toBe("unavailable");
  });

  it("un limitador no disponible sugiere reintentar en 60 segundos", () => {
    expect(
      retryAfterSeconds({
        success: false,
        limit: 0,
        remaining: 0,
        reset: 0,
        reason: "unavailable",
      }),
    ).toBe(60);
  });
});

describe("limitadores sin Upstash", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("checkout falla cerrado en producción", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");

    await expect(limitCheckout("user-1")).resolves.toMatchObject({
      success: false,
      reason: "unavailable",
    });
  });

  it("webhook mantiene fail-open en producción", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");

    await expect(limitWebhook("203.0.113.7")).resolves.toMatchObject({
      success: true,
    });
  });
});

describe("rateLimitFailureReason", () => {
  it("normaliza éxito, límite y disponibilidad", () => {
    expect(
      rateLimitFailureReason({
        success: true,
        limit: 5,
        remaining: 4,
        reset: Date.now(),
      }),
    ).toBeNull();
    expect(
      rateLimitFailureReason({
        success: false,
        limit: 5,
        remaining: 0,
        reset: Date.now(),
        reason: "limited",
      }),
    ).toBe("limited");
    expect(
      rateLimitFailureReason({
        success: false,
        limit: 0,
        remaining: 0,
        reset: 0,
        reason: "unavailable",
      }),
    ).toBe("unavailable");
  });
});
