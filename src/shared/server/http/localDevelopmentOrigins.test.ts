import { describe, expect, it } from "vitest";

import { isLocalDevelopment, localDevelopmentOrigins } from "./localDevelopmentOrigins";

describe("localDevelopmentOrigins", () => {
  it("returns the local origins only in development", () => {
    expect(localDevelopmentOrigins(true)).toEqual(["http://localhost:4322", "http://127.0.0.1:4322"]);
    expect(localDevelopmentOrigins(false)).toEqual([]);
  });

  it("is development only with astro dev and never on Vercel", () => {
    expect(isLocalDevelopment({ NODE_ENV: "development" })).toBe(true);
    expect(isLocalDevelopment({ NODE_ENV: "production" })).toBe(false);
    expect(isLocalDevelopment({ NODE_ENV: "test" })).toBe(false);
    expect(isLocalDevelopment({ NODE_ENV: "development", VERCEL: "1" })).toBe(false);
  });
});
