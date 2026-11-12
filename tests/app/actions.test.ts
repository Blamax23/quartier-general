import { describe, expect, it, vi } from "vitest";
import { handleActionResult } from "@/app/actionResult";
import { mapDbError, renameAgentCore, saveMyLookCore, setToolConnectedCore } from "@/app/actionsCore";
import { lookSchema } from "@/data/lookSchema";
import { AGENTS } from "@/data/agents";

describe("handleActionResult", () => {
  it("redirects to login on 401", () => {
    const push = vi.fn();
    expect(handleActionResult({ ok: false, status: 401, error: "x" }, push)).toBe("x");
    expect(push).toHaveBeenCalledWith("/login");
  });
  it("returns null on ok and the error otherwise", () => {
    const push = vi.fn();
    expect(handleActionResult({ ok: true }, push)).toBeNull();
    expect(handleActionResult({ ok: false, status: 409, error: "pris" }, push)).toBe("pris");
    expect(push).not.toHaveBeenCalled();
  });
});

describe("mapDbError", () => {
  it("maps Postgres codes", () => {
    expect(mapDbError({ code: "42501", message: "" })).toMatchObject({ ok: false, status: 403 });
    expect(mapDbError({ code: "23505", message: "" })).toEqual({ ok: false, status: 409, error: "Ce prénom est déjà pris." });
    expect(mapDbError({ code: "XX", message: "" }).ok).toBe(false);
  });
});

const goodLook = AGENTS[0].look;
describe("lookSchema", () => {
  it("accepts every default look", () => {
    for (const a of AGENTS) expect(lookSchema.safeParse(a.look).success).toBe(true);
  });
  it("rejects bad hair, bad colour, unknown extras", () => {
    expect(lookSchema.safeParse({ ...goodLook, hair: "mohawk" }).success).toBe(false);
    expect(lookSchema.safeParse({ ...goodLook, skin: "red" }).success).toBe(false);
    expect(lookSchema.safeParse({ ...goodLook, extras: { evil: true } }).success).toBe(false);
    expect(lookSchema.safeParse({ ...goodLook, extras: { glasses: false } }).success).toBe(false);
  });
});

/** Faux client Supabase minimal et chaînable. */
function fake(opts: {
  user?: boolean; account?: { agent_id: string } | null; overrides?: { agent_id: string; name: string | null }[];
  updateResult?: { data: unknown[] | null; error: { code: string; message: string } | null };
}) {
  const calls: { table: string; op: string; payload?: unknown; eq?: unknown[] }[] = [];
  const db = {
    auth: { getUser: async () => ({ data: { user: opts.user === false ? null : { id: "u1" } }, error: null }) },
    from(table: string) {
      const rec: { table: string; op: string; payload?: unknown; eq?: unknown[] } = { table, op: "select", eq: [] };
      const b: Record<string, unknown> = {
        select: () => b,
        eq: (...a: unknown[]) => { rec.eq!.push(...a); return b; },
        maybeSingle: async () => ({ data: opts.account === undefined ? { agent_id: "maxime" } : opts.account, error: null }),
        update: (p: unknown) => { rec.op = "update"; rec.payload = p; calls.push(rec); return b; },
        upsert: async (p: unknown) => { rec.op = "upsert"; rec.payload = p; calls.push(rec); return opts.updateResult ?? { data: [{}], error: null }; },
        then: (res: (v: unknown) => unknown) => {
          if (rec.op === "update") return res(opts.updateResult ?? { data: [{}], error: null });
          return res({ data: opts.overrides ?? [], error: null });
        },
      };
      return b;
    },
  };
  return { db: db as never, calls };
}

describe("renameAgentCore", () => {
  it("401 without a session", async () => {
    const { db } = fake({ user: false });
    expect(await renameAgentCore(db, "lea", "Zoé2")).toMatchObject({ ok: false, status: 401, error: "Session expirée, reconnecte-toi." });
  });
  it("rejects an unknown agent and an invalid name", async () => {
    const { db } = fake({});
    expect((await renameAgentCore(db, "nobody", "Bob")).ok).toBe(false);
    const r = await renameAgentCore(db, "lea", "🚗");
    expect(r.ok).toBe(false);
    expect((r as { status?: number }).status).toBeUndefined();
  });
  it("refuses another agent's default name (case-insensitive)", async () => {
    const { db } = fake({ overrides: [] });
    expect((await renameAgentCore(db, "lea", "ZOÉ")).ok).toBe(false);
  });
  it("uses stored overrides as effective names, and frees renamed defaults", async () => {
    // Zoé renommée "Zozo" : son prénom d'origine redevient libre, "zozo" est pris.
    const { db } = fake({ overrides: [{ agent_id: "zoe", name: "Zozo" }] });
    expect((await renameAgentCore(db, "lea", "zozo")).ok).toBe(false);
    expect((await renameAgentCore(db, "lea", "Zoé")).ok).toBe(true);
  });
  it("allows keeping an agent's own current name", async () => {
    const { db } = fake({ overrides: [] });
    expect((await renameAgentCore(db, "lea", "Léa")).ok).toBe(true);
  });
  it("writes the cleaned name and maps RLS refusal to 403", async () => {
    const f = fake({});
    expect(await renameAgentCore(f.db, "lea", "  Nova ")).toEqual({ ok: true });
    expect(f.calls[0]).toMatchObject({ table: "agent_overrides", op: "update", payload: { name: "Nova", updated_by: "u1" } });
    const g = fake({ updateResult: { data: null, error: { code: "42501", message: "renommage interdit" } } });
    expect(await renameAgentCore(g.db, "adrien", "Nova")).toMatchObject({ ok: false, status: 403 });
    const h = fake({ updateResult: { data: [], error: null } });
    expect(await renameAgentCore(h.db, "adrien", "Nova")).toMatchObject({ ok: false, status: 403 });
    const i = fake({ updateResult: { data: null, error: { code: "23505", message: "dup" } } });
    expect(await renameAgentCore(i.db, "lea", "Nova")).toMatchObject({ ok: false, status: 409 });
  });
});

describe("saveMyLookCore", () => {
  it("writes only the caller's own agent", async () => {
    const f = fake({ account: { agent_id: "adrien" } });
    expect(await saveMyLookCore(f.db, goodLook)).toEqual({ ok: true });
    expect(f.calls[0].eq).toEqual(["agent_id", "adrien"]);
  });
  it("rejects an invalid look and a missing account", async () => {
    expect((await saveMyLookCore(fake({}).db, { hair: "x" })).ok).toBe(false);
    expect(await saveMyLookCore(fake({ user: false }).db, goodLook)).toMatchObject({ status: 401 });
    expect(await saveMyLookCore(fake({ account: null }).db, goodLook)).toMatchObject({ status: 403 });
  });
});

describe("setToolConnectedCore", () => {
  it("upserts a known tool, rejects unknown, 401 without session", async () => {
    const f = fake({});
    expect(await setToolConnectedCore(f.db, "figma", true)).toEqual({ ok: true });
    expect(f.calls[0]).toMatchObject({ table: "tool_connections", op: "upsert", payload: { tool_id: "figma", connected: true } });
    expect((await setToolConnectedCore(f.db, "wetransfer", true)).ok).toBe(false);
    expect(await setToolConnectedCore(fake({ user: false }).db, "figma", true)).toMatchObject({ status: 401 });
  });
});
