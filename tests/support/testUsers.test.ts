// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertLocalSupabase, localEnv } from "./testUsers";

describe("assertLocalSupabase", () => {
  it("accepts only the local Supabase (127.0.0.1 or localhost)", () => {
    expect(() => assertLocalSupabase("http://127.0.0.1:55421")).not.toThrow();
    expect(() => assertLocalSupabase("http://localhost:55421/")).not.toThrow();
  });

  it("refuses any other host with a clear French error", () => {
    for (const url of [
      "https://abcd.supabase.co",
      "http://127.0.0.1.evil.example:55421",
      "http://localhost.example.com",
      "http://10.0.0.2:55421",
      "",
      "pas une url",
    ]) {
      expect(() => assertLocalSupabase(url), url).toThrow(/Supabase LOCAL/);
    }
  });
});

describe("localEnv", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("refuses a remote SUPABASE_TEST_URL before any user is created", () => {
    vi.stubEnv("SUPABASE_TEST_URL", "https://prod-project.supabase.co");
    expect(() => localEnv()).toThrow(/Supabase LOCAL/);
  });

  it("keeps a local SUPABASE_TEST_URL", () => {
    vi.stubEnv("SUPABASE_TEST_URL", "http://127.0.0.1:55421");
    vi.stubEnv("SUPABASE_TEST_ANON_KEY", "anon");
    vi.stubEnv("SUPABASE_TEST_SERVICE_ROLE_KEY", "service");
    expect(localEnv().API_URL).toBe("http://127.0.0.1:55421");
  });
});
