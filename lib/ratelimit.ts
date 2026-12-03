import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export type RateLimitFailureReason = "limited" | "unavailable";
export type RateLimitMode = "open" | "closed";

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  /** Timestamp en milisegundos en que se reinicia la ventana. */
  reset: number;
  /** Presente cuando `success` es false. */
  reason?: RateLimitFailureReason;
}

export type RateLimitFlow =
  | "login"
  | "admin-verify"
  | "checkout"
  | "mock-payment"
  | "webhook";

export interface RateLimitEnvironment {
  nodeEnv?: string;
  vercelEnv?: string;
}

/**
 * Política de fallo por flujo.
 *
 * - Producción: login, admin verify, checkout y mock payment fallan cerrados.
 * - Webhook: siempre fail-open documentado. Mercado Pago reintenta y no
 *   queremos bloquear notificaciones legítimas si Upstash se cae; la firma y
 *   la consulta a MP siguen siendo la fuente de verdad.
 * - Desarrollo/test: fail-open para no bloquear el trabajo local.
 */
export function resolveRateLimitMode(
  flow: RateLimitFlow,
  env: RateLimitEnvironment = {
    nodeEnv: process.env.NODE_ENV,
    vercelEnv: process.env.VERCEL_ENV,
  },
): RateLimitMode {
  if (flow === "webhook") return "open";

  const production =
    env.nodeEnv === "production" || env.vercelEnv === "production";
  return production ? "closed" : "open";
}

/** Motivo normalizado para que los callers no dependan del shape de Upstash. */
export function rateLimitFailureReason(
  result: RateLimitResult,
): RateLimitFailureReason | null {
  if (result.success) return null;
  return result.reason ?? "limited";
}

const FAIL_OPEN: RateLimitResult = {
  success: true,
  limit: 0,
  remaining: 0,
  reset: 0,
};

function unavailable(): RateLimitResult {
  return {
    success: false,
    limit: 0,
    remaining: 0,
    reset: 0,
    reason: "unavailable",
  };
}

let warnedMissingConfig = false;
let checkoutLimiter: Ratelimit | null | undefined;
let mockLimiter: Ratelimit | null | undefined;
let webhookLimiter: Ratelimit | null | undefined;
let loginLimiter: Ratelimit | null | undefined;
let adminVerifyLimiter: Ratelimit | null | undefined;

function createLimiter(
  prefix: string,
  limit: number,
  window: `${number} ${"s" | "m" | "h"}`,
): Ratelimit | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!url || !token) {
    if (!warnedMissingConfig) {
      warnedMissingConfig = true;
      console.warn(
        "[ratelimit] UPSTASH_REDIS_REST_URL/TOKEN no configuradas: " +
          "los flujos críticos fallan cerrados en producción.",
      );
    }
    return null;
  }

  return new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(limit, window),
    analytics: false,
    prefix: `gadu:${prefix}`,
  });
}

function getCheckoutLimiter(): Ratelimit | null {
  if (checkoutLimiter === undefined) {
    checkoutLimiter = createLimiter("checkout", 5, "1 m");
  }
  return checkoutLimiter;
}

function getMockLimiter(): Ratelimit | null {
  if (mockLimiter === undefined) {
    mockLimiter = createLimiter("mock-payment", 5, "1 m");
  }
  return mockLimiter;
}

function getWebhookLimiter(): Ratelimit | null {
  if (webhookLimiter === undefined) {
    webhookLimiter = createLimiter("webhook", 60, "1 m");
  }
  return webhookLimiter;
}

function getLoginLimiter(): Ratelimit | null {
  if (loginLimiter === undefined) {
    loginLimiter = createLimiter("login", 5, "15 m");
  }
  return loginLimiter;
}

function getAdminVerifyLimiter(): Ratelimit | null {
  if (adminVerifyLimiter === undefined) {
    adminVerifyLimiter = createLimiter("admin-verify", 5, "15 m");
  }
  return adminVerifyLimiter;
}

async function limit(
  limiter: Ratelimit | null,
  identifier: string,
  mode: RateLimitMode,
): Promise<RateLimitResult> {
  if (!limiter) return mode === "closed" ? unavailable() : FAIL_OPEN;

  try {
    const result = await limiter.limit(identifier);
    if (result.success) {
      return {
        success: true,
        limit: result.limit,
        remaining: result.remaining,
        reset: result.reset,
      };
    }
    return {
      success: false,
      limit: result.limit,
      remaining: result.remaining,
      reset: result.reset,
      reason: "limited",
    };
  } catch (error) {
    console.error(
      `[ratelimit] error consultando Upstash; modo ${mode}`,
      error,
    );
    return mode === "closed" ? unavailable() : FAIL_OPEN;
  }
}

/** 5 requests por minuto por usuario autenticado. Crítico en producción. */
export function limitCheckout(userId: string): Promise<RateLimitResult> {
  return limit(getCheckoutLimiter(), userId, resolveRateLimitMode("checkout"));
}

/** 5 requests por minuto por usuario autenticado. Crítico en producción. */
export function limitMockPayment(userId: string): Promise<RateLimitResult> {
  return limit(
    getMockLimiter(),
    userId,
    resolveRateLimitMode("mock-payment"),
  );
}

/** 60 requests por minuto por IP. Fail-open documentado para el webhook. */
export function limitWebhook(ip: string): Promise<RateLimitResult> {
  return limit(getWebhookLimiter(), ip, resolveRateLimitMode("webhook"));
}

/** 5 intentos de inicio de sesión cada 15 minutos por IP. Crítico en producción. */
export function limitLogin(ip: string): Promise<RateLimitResult> {
  return limit(getLoginLimiter(), ip, resolveRateLimitMode("login"));
}

/** 5 intentos de clave maestra cada 15 minutos por IP + usuario. */
export function limitAdminVerify(identifier: string): Promise<RateLimitResult> {
  return limit(
    getAdminVerifyLimiter(),
    identifier,
    resolveRateLimitMode("admin-verify"),
  );
}

/** IP del cliente según los headers de Vercel; "unknown" como último recurso. */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first) return first;

  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "unknown";
}

/** Header estándar para que el cliente sepa cuándo reintentar. */
export function retryAfterSeconds(result: RateLimitResult): number {
  if (!result.reset) return 60;
  return Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
}
