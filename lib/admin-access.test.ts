import { describe, expect, it } from "vitest";

import { resolveAdminNextPath } from "@/lib/admin-access";
import { resolveAdminMfaRequired } from "@/lib/flags";
import { evaluateAdminMfaGate } from "@/lib/mfa";

/**
 * Composición que usan el layout y `getAdminSession`: primero se decide si
 * MFA es obligatorio, después se evalúa el nivel de garantía de la sesión.
 */
function adminGate(input: {
  configured?: string;
  nodeEnv?: string;
  vercelEnv?: string;
  currentLevel: string | null;
  nextLevel: string | null;
}) {
  const required = resolveAdminMfaRequired(input);
  return {
    required,
    gate: evaluateAdminMfaGate({
      required,
      currentLevel: input.currentLevel,
      nextLevel: input.nextLevel,
    }),
  };
}

describe("admin access with MFA", () => {
  it("deniega una sesión aal1 en producción aunque el flag esté en false", () => {
    expect(
      adminGate({
        configured: "false",
        nodeEnv: "production",
        currentLevel: "aal1",
        nextLevel: "aal2",
      }),
    ).toEqual({ required: true, gate: "verify" });
  });

  it("manda a enrolar si producción no tiene factor", () => {
    expect(
      adminGate({
        nodeEnv: "production",
        currentLevel: "aal1",
        nextLevel: "aal1",
      }),
    ).toEqual({ required: true, gate: "enroll" });
  });

  it("permite una sesión aal2 en producción", () => {
    expect(
      adminGate({
        configured: "false",
        nodeEnv: "production",
        currentLevel: "aal2",
        nextLevel: "aal2",
      }),
    ).toEqual({ required: true, gate: "ok" });
  });

  it("permite aal1 en desarrollo si MFA no está configurado", () => {
    expect(
      adminGate({
        nodeEnv: "development",
        currentLevel: "aal1",
        nextLevel: "aal1",
      }),
    ).toEqual({ required: false, gate: "ok" });
  });

  it("exige MFA en desarrollo si el flag es true", () => {
    expect(
      adminGate({
        configured: "true",
        nodeEnv: "development",
        currentLevel: "aal1",
        nextLevel: "aal1",
      }),
    ).toEqual({ required: true, gate: "enroll" });
  });
});

describe("resolveAdminNextPath", () => {
  it("conserva la subruta profunda del panel", () => {
    expect(resolveAdminNextPath("/admin/super", "/admin")).toBe(
      "/admin/super",
    );
    expect(
      resolveAdminNextPath("/es/admin/sorteos/abc", "/es/admin"),
    ).toBe("/es/admin/sorteos/abc");
  });

  it("rechaza rutas externas o fuera del panel", () => {
    expect(resolveAdminNextPath("//evil.example/admin", "/admin")).toBe(
      "/admin",
    );
    expect(resolveAdminNextPath("/perfil", "/admin")).toBe("/admin");
    expect(resolveAdminNextPath("/en/administer", "/admin")).toBe("/admin");
    expect(resolveAdminNextPath(null, "/admin")).toBe("/admin");
  });
});
