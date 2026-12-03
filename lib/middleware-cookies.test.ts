import { NextResponse } from "next/server";
import { describe, expect, it } from "vitest";

import {
  copyCookies,
  copySafeHeaders,
  redirectWithCookies,
} from "@/lib/middleware-cookies";

function responseWithCookies() {
  const response = NextResponse.next();
  response.headers.set("link", "</es>; rel=alternate");
  response.headers.set("vary", "Cookie");
  response.headers.set("content-type", "text/html");
  response.headers.set("content-length", "123");
  response.cookies.set({
    name: "sb-ref-auth-token.0",
    value: "chunk-0",
    path: "/",
    httpOnly: true,
  });
  response.cookies.set({
    name: "sb-ref-auth-token.1",
    value: "chunk-1",
    path: "/",
    httpOnly: true,
  });
  response.cookies.set({
    name: "sb-ref-auth-token.2",
    value: "",
    path: "/",
    maxAge: 0,
  });
  return response;
}

describe("copySafeHeaders", () => {
  it("copia headers seguros y excluye body/location/set-cookie", () => {
    const source = responseWithCookies();
    source.headers.set("location", "/otro");
    const target = NextResponse.redirect("https://gadu.example/");

    copySafeHeaders(source, target);

    expect(target.headers.get("link")).toBe("</es>; rel=alternate");
    expect(target.headers.get("vary")).toBe("Cookie");
    expect(target.headers.get("content-type")).toBeNull();
    expect(target.headers.get("content-length")).toBeNull();
    expect(target.headers.get("set-cookie")).toBeNull();
    expect(target.headers.get("location")).toBe("https://gadu.example/");
  });
});

describe("copyCookies", () => {
  it("conserva cookies fragmentadas y de expiración", () => {
    const source = responseWithCookies();
    const target = NextResponse.next();

    copyCookies(source, target);

    const cookies = target.cookies.getAll();
    expect(cookies.map((cookie) => cookie.name)).toEqual([
      "sb-ref-auth-token.0",
      "sb-ref-auth-token.1",
      "sb-ref-auth-token.2",
    ]);
    expect(cookies[0].value).toBe("chunk-0");
    expect(cookies[1].value).toBe("chunk-1");
    expect(cookies[2].maxAge).toBe(0);
  });

  it("la sesión refrescada gana si colisiona con una cookie de next-intl", () => {
    const intl = NextResponse.next();
    intl.cookies.set({ name: "NEXT_LOCALE", value: "es", path: "/" });
    const session = NextResponse.next();
    session.cookies.set({ name: "NEXT_LOCALE", value: "pt", path: "/" });

    const target = NextResponse.next();
    copyCookies(intl, target);
    copyCookies(session, target);

    expect(target.cookies.get("NEXT_LOCALE")?.value).toBe("pt");
  });
});

describe("redirectWithCookies", () => {
  it("crea el redirect y aplica ambas respuestas", () => {
    const intl = responseWithCookies();
    const session = NextResponse.next();
    session.cookies.set({
      name: "sb-ref-auth-token",
      value: "fresh-session",
      path: "/",
      httpOnly: true,
    });

    const target = redirectWithCookies({
      location: "/",
      status: 307,
      requestUrl: "https://gadu.example/en",
      intlResponse: intl,
      sessionResponse: session,
    });

    expect(target.status).toBe(307);
    expect(target.headers.get("cache-control")).toBe(
      "no-store, must-revalidate",
    );
    expect(target.headers.get("location")).toBe("https://gadu.example/");
    expect(target.headers.get("link")).toBe("</es>; rel=alternate");
    expect(target.headers.get("content-type")).toBeNull();
    expect(
      target.cookies.getAll().map((cookie) => cookie.name),
    ).toEqual([
      "sb-ref-auth-token.0",
      "sb-ref-auth-token.1",
      "sb-ref-auth-token.2",
      "sb-ref-auth-token",
    ]);
    expect(target.cookies.get("sb-ref-auth-token")?.value).toBe(
      "fresh-session",
    );
  });

  it("funciona sin respuestas intermedias", () => {
    const target = redirectWithCookies({
      location: "https://gadu.example/login",
      requestUrl: "https://gadu.example/",
    });

    expect(target.status).toBe(307);
    expect(target.headers.get("location")).toBe(
      "https://gadu.example/login",
    );
  });
});
