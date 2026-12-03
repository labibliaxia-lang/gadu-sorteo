import { describe, expect, it } from "vitest";

import { resolveAuthRedirectHost } from "@/lib/auth-callback-url";

describe("resolveAuthRedirectHost", () => {
  it("acepta el host canónico configurado", () => {
    expect(
      resolveAuthRedirectHost({
        configuredUrl: "https://gadu.example",
        forwardedHost: "gadu.example",
        nodeEnv: "production",
      }),
    ).toBe("https://gadu.example");
  });

  it("normaliza el puerto por defecto", () => {
    expect(
      resolveAuthRedirectHost({
        configuredUrl: "https://gadu.example",
        forwardedHost: "gadu.example:443",
        nodeEnv: "production",
      }),
    ).toBe("https://gadu.example");
  });

  it("rechaza un host parecido y cae al canónico", () => {
    expect(
      resolveAuthRedirectHost({
        configuredUrl: "https://gadu.example",
        forwardedHost: "gadu.example.evil.com",
        nodeEnv: "production",
      }),
    ).toBe("https://gadu.example");
  });

  it("rechaza listas de hosts", () => {
    expect(
      resolveAuthRedirectHost({
        configuredUrl: "https://gadu.example",
        forwardedHost: "gadu.example, evil.example",
        nodeEnv: "production",
      }),
    ).toBe("https://gadu.example");
  });

  it("rechaza userinfo en el host", () => {
    expect(
      resolveAuthRedirectHost({
        configuredUrl: "https://gadu.example",
        forwardedHost: "evil.example@gadu.example",
        nodeEnv: "production",
      }),
    ).toBe("https://gadu.example");
  });

  it("rechaza esquemas embebidos", () => {
    expect(
      resolveAuthRedirectHost({
        configuredUrl: "https://gadu.example",
        forwardedHost: "https://gadu.example",
        nodeEnv: "production",
      }),
    ).toBe("https://gadu.example");
  });

  it("rechaza hosts con punto final", () => {
    expect(
      resolveAuthRedirectHost({
        configuredUrl: "https://gadu.example",
        forwardedHost: "gadu.example.",
        nodeEnv: "production",
      }),
    ).toBe("https://gadu.example");
  });

  it("permite localhost solo en desarrollo", () => {
    expect(
      resolveAuthRedirectHost({
        forwardedHost: "localhost:3000",
        nodeEnv: "development",
      }),
    ).toBe("http://localhost:3000");

    expect(
      resolveAuthRedirectHost({
        forwardedHost: "localhost:3000",
        nodeEnv: "production",
      }),
    ).toBeNull();
  });

  it("usa el origen local de la request en desarrollo", () => {
    expect(
      resolveAuthRedirectHost({
        requestOrigin: "http://127.0.0.1:3000",
        nodeEnv: "development",
      }),
    ).toBe("http://127.0.0.1:3000");
  });

  it("acepta la URL de Vercel", () => {
    expect(
      resolveAuthRedirectHost({
        vercelUrl: "gadu-preview.vercel.app",
        nodeEnv: "production",
      }),
    ).toBe("https://gadu-preview.vercel.app");
  });

  it("no usa un localhost configurado en producción", () => {
    expect(
      resolveAuthRedirectHost({
        configuredUrl: "http://localhost:3000",
        nodeEnv: "production",
      }),
    ).toBeNull();
  });

  it("devuelve null si no hay ningún host confiable", () => {
    expect(
      resolveAuthRedirectHost({
        forwardedHost: "evil.example",
        nodeEnv: "production",
      }),
    ).toBeNull();
  });
});
