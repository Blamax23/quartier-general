import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AGENTS } from "@/data/agents";
import { ROOMS } from "@/data/rooms";

describe("migration 0001: seed agent_overrides", () => {
  const sql = readFileSync("supabase/migrations/0001_qg.sql", "utf8");
  const seeded = [...sql.matchAll(/^\s*\('([a-z]+)', '(video|dev)'\)/gm)].map((m) => [m[1], m[2]]);
  const expected = AGENTS.map((a) => [a.id, ROOMS.find((r) => r.id === a.room)!.wing]);

  it("contains the 29 agents with their wing, same as AGENTS", () => {
    expect(expected).toHaveLength(29);
    expect(seeded).toEqual(expected);
  });

  it("maxime is dev and adrien is video", () => {
    expect(seeded).toContainEqual(["maxime", "dev"]);
    expect(seeded).toContainEqual(["adrien", "video"]);
  });
});
