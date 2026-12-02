import { describe, expect, it, vi } from "vitest";
import {
  cancelMissionCore, createMissionCore, decideMissionCore, kickMissionsCore, replyMissionCore, retryMissionCore, saveProjectCore,
  setProjectHiddenCore,
} from "@/app/actionsCore";

type RpcResult = { data: unknown[] | null; error: { code: string; message: string } | null };

function fake(opts: { user?: boolean; projects?: string[]; rpc?: Record<string, RpcResult> } = {}) {
  const rpcCalls: { fn: string; args: unknown }[] = [];
  const db = {
    auth: { getUser: async () => ({ data: { user: opts.user === false ? null : { id: "u1" } }, error: null }) },
    from: (table: string) => ({
      select: async () => ({ data: table === "projects" ? (opts.projects ?? ["p1"]).map((id) => ({ id })) : [], error: null }),
    }),
    rpc: async (fn: string, args: unknown) => {
      rpcCalls.push({ fn, args });
      return opts.rpc?.[fn] ?? { data: fn === "mission_dispatch_failed" ? null : [], error: null };
    },
  };
  return { db: db as never, rpcCalls };
}
const ok = (data: unknown[]): RpcResult => ({ data, error: null });
const fail = (code: string, message: string): RpcResult => ({ data: null, error: { code, message } });
const NOT_STARTED = "La demande est enregistrée mais le robot n'a pas pu démarrer.";

describe("createMissionCore", () => {
  it("validates text length and unknown project before any RPC", async () => {
    const f = fake();
    const dispatch = vi.fn(async () => true);
    expect((await createMissionCore(f.db, dispatch, "p1", " ab ", false, false)).ok).toBe(false);
    expect((await createMissionCore(f.db, dispatch, "p1", "x".repeat(2001), false, false)).ok).toBe(false);
    expect(await createMissionCore(f.db, dispatch, "nope", "une demande", false, false)).toMatchObject({ ok: false, error: "Projet inconnu." });
    expect(f.rpcCalls).toEqual([]);
    expect(dispatch).not.toHaveBeenCalled();
  });
  it("dispatches triage with the returned token", async () => {
    const f = fake({ rpc: { mission_create: ok([{ id: "m1", token: "t1" }]) } });
    const dispatch = vi.fn(async () => true);
    expect(await createMissionCore(f.db, dispatch, "p1", "  une demande  ", true, false)).toEqual({ ok: true });
    expect(f.rpcCalls[0]).toEqual({ fn: "mission_create", args: { p_project: "p1", p_what: "une demande", p_urgent: true, p_order_only: false } });
    expect(dispatch).toHaveBeenCalledWith({ missionId: "m1", token: "t1", mode: "triage" });
  });
  it("ordre only: passes p_order_only and still dispatches the triage run", async () => {
    const f = fake({ rpc: { mission_create: ok([{ id: "m2", token: "t2" }]) } });
    const dispatch = vi.fn(async () => true);
    expect(await createMissionCore(f.db, dispatch, "p1", "un ordre test", false, true)).toEqual({ ok: true });
    expect(f.rpcCalls[0]).toEqual({ fn: "mission_create", args: { p_project: "p1", p_what: "un ordre test", p_urgent: false, p_order_only: true } });
    expect(dispatch).toHaveBeenCalledWith({ missionId: "m2", token: "t2", mode: "triage" });
  });
  it("rejects a non-boolean orderOnly before any RPC", async () => {
    const f = fake();
    const bad = await createMissionCore(f.db, vi.fn(), "p1", "une demande", false, "oui" as unknown as boolean);
    expect(bad).toEqual({ ok: false, error: "Requête invalide." });
    expect(f.rpcCalls).toEqual([]);
  });
  it("dispatch false → mission_dispatch_failed and error message", async () => {
    const f = fake({ rpc: { mission_create: ok([{ id: "m1", token: "t1" }]) } });
    expect(await createMissionCore(f.db, async () => false, "p1", "une demande", false, false)).toEqual({ ok: false, error: NOT_STARTED });
    expect(f.rpcCalls[1]).toEqual({ fn: "mission_dispatch_failed", args: { p_id: "m1" } });
  });
});

describe("decideMissionCore", () => {
  it("go dispatches dev for each returned row; refuse does not dispatch", async () => {
    const f = fake({ rpc: { mission_decide: ok([{ id: "m2", token: "t2" }]) } });
    const dispatch = vi.fn(async () => true);
    expect(await decideMissionCore(f.db, dispatch, "m1", true)).toEqual({ ok: true });
    expect(f.rpcCalls[0]).toEqual({ fn: "mission_decide", args: { p_id: "m1", p_go: true } });
    expect(dispatch).toHaveBeenCalledWith({ missionId: "m2", token: "t2", mode: "dev" });
    const g = fake({ rpc: { mission_decide: ok([]) } });
    const d2 = vi.fn(async () => true);
    expect(await decideMissionCore(g.db, d2, "m1", false)).toEqual({ ok: true });
    expect(d2).not.toHaveBeenCalled();
  });
  it("42501 → 403 « Seul Maxime peut décider. »; P0001 message passed through", async () => {
    const dispatch = vi.fn(async () => true);
    expect(await decideMissionCore(fake({ rpc: { mission_decide: fail("42501", "x") } }).db, dispatch, "m", true))
      .toEqual({ ok: false, status: 403, error: "Seul Maxime peut décider." });
    expect(await decideMissionCore(fake({ rpc: { mission_decide: fail("P0001", "Mission inconnue.") } }).db, dispatch, "m", true))
      .toEqual({ ok: false, error: "Mission inconnue." });
    expect(dispatch).not.toHaveBeenCalled();
  });
  it("dispatch failure marks that mission failed", async () => {
    const f = fake({ rpc: { mission_decide: ok([{ id: "m2", token: "t2" }]) } });
    expect(await decideMissionCore(f.db, async () => false, "m1", true)).toEqual({ ok: false, error: NOT_STARTED });
    expect(f.rpcCalls[1]).toEqual({ fn: "mission_dispatch_failed", args: { p_id: "m2" } });
  });
});

describe("retryMissionCore", () => {
  it("dispatches each row with its own mode (triage then dev)", async () => {
    const f = fake({ rpc: { mission_retry: ok([{ id: "a", token: "ta", mode: "triage" }, { id: "b", token: "tb", mode: "dev" }, { id: "c", token: "tc", mode: "dev" }]) } });
    const dispatch = vi.fn(async () => true);
    expect(await retryMissionCore(f.db, dispatch, "a")).toEqual({ ok: true });
    expect(dispatch.mock.calls.map((c) => (c as unknown[])[0])).toEqual([
      { missionId: "a", token: "ta", mode: "triage" },
      { missionId: "b", token: "tb", mode: "dev" },
      { missionId: "c", token: "tc", mode: "dev" },
    ]);
  });
});

describe("42501 messages per action", () => {
  it("retry says « Seul Maxime peut relancer. »", async () => {
    expect(await retryMissionCore(fake({ rpc: { mission_retry: fail("42501", "x") } }).db, async () => true, "m"))
      .toEqual({ ok: false, status: 403, error: "Seul Maxime peut relancer." });
  });
  it("create says « Compte inconnu, reconnecte-toi. » and errors on zero rows", async () => {
    expect(await createMissionCore(fake({ rpc: { mission_create: fail("42501", "x") } }).db, async () => true, "p1", "une demande", false, false))
      .toEqual({ ok: false, status: 403, error: "Compte inconnu, reconnecte-toi." });
    const d = vi.fn(async () => true);
    expect((await createMissionCore(fake({ rpc: { mission_create: ok([]) } }).db, d, "p1", "une demande", false, false)).ok).toBe(false);
    expect(d).not.toHaveBeenCalled();
  });
});

describe("kickMissionsCore", () => {
  it("dispatches every claimed mission in dev; failures flagged individually", async () => {
    const f = fake({ rpc: { mission_kick: ok([{ id: "a", token: "ta" }, { id: "b", token: "tb" }]) } });
    const dispatch = vi.fn(async ({ missionId }: { missionId: string }) => missionId !== "a");
    expect(await kickMissionsCore(f.db, dispatch)).toEqual({ ok: false, error: NOT_STARTED });
    expect(dispatch).toHaveBeenCalledTimes(2);
    expect(f.rpcCalls.filter((c) => c.fn === "mission_dispatch_failed")).toEqual([{ fn: "mission_dispatch_failed", args: { p_id: "a" } }]);
  });
});

describe("auth", () => {
  it("every core returns 401 when no user", async () => {
    const f = fake({ user: false });
    const d = vi.fn(async () => true);
    for (const r of [
      await createMissionCore(f.db, d, "p1", "une demande", false, false),
      await decideMissionCore(f.db, d, "m", true),
      await retryMissionCore(f.db, d, "m"),
      await kickMissionsCore(f.db, d),
    ]) expect(r).toMatchObject({ ok: false, status: 401 });
    expect(f.rpcCalls).toEqual([]);
  });
});

describe("projects", () => {
  it("saveProject trims and calls project_save (null id = new project)", async () => {
    const f = fake({ rpc: { project_save: ok(["lincea"]) } });
    expect(await saveProjectCore(f.db, null, "  Lincea ", " Blamax23/Lincea ", " main ")).toEqual({ ok: true });
    expect(f.rpcCalls[0]).toEqual({
      fn: "project_save",
      args: { p_id: null, p_name: "Lincea", p_repo: "Blamax23/Lincea", p_default_branch: "main" },
    });
  });
  it("saveProject validates the name before any RPC and maps 42501", async () => {
    const f = fake();
    expect(await saveProjectCore(f.db, null, "   ", "", "main")).toMatchObject({ ok: false });
    expect(f.rpcCalls).toEqual([]);
    const denied = fake({ rpc: { project_save: fail("42501", "x") } });
    expect(await saveProjectCore(denied.db, "p1", "Nom", "", "main")).toMatchObject({
      ok: false, status: 403, error: "Seul Maxime peut gérer les projets.",
    });
    const refused = fake({ rpc: { project_save: fail("P0001", "Un projet porte déjà ce nom.") } });
    expect(await saveProjectCore(refused.db, null, "Nom", "", "main")).toEqual({ ok: false, error: "Un projet porte déjà ce nom." });
  });
  it("setProjectHidden calls project_set_hidden and rejects bad input", async () => {
    const f = fake({ rpc: { project_set_hidden: ok([]) } });
    expect(await setProjectHiddenCore(f.db, "p1", true)).toEqual({ ok: true });
    expect(f.rpcCalls[0]).toEqual({ fn: "project_set_hidden", args: { p_id: "p1", p_hidden: true } });
    expect(await setProjectHiddenCore(f.db, "p1", "oui" as unknown as boolean)).toEqual({ ok: false, error: "Requête invalide." });
  });
});

describe("discussion", () => {
  it("replyMission trims, calls mission_reply and dispatches a new triage", async () => {
    const f = fake({ rpc: { mission_reply: ok([{ id: "m1", token: "t9" }]) } });
    const dispatch = vi.fn(async () => true);
    expect(await replyMissionCore(f.db, dispatch, "m1", "  Page codée ")).toEqual({ ok: true });
    expect(f.rpcCalls[0]).toEqual({ fn: "mission_reply", args: { p_id: "m1", p_text: "Page codée" } });
    expect(dispatch).toHaveBeenCalledWith({ missionId: "m1", token: "t9", mode: "triage" });
  });
  it("replyMission rejects an empty answer and maps 42501", async () => {
    const f = fake();
    expect(await replyMissionCore(f.db, vi.fn(), "m1", "   ")).toMatchObject({ ok: false });
    expect(f.rpcCalls).toEqual([]);
    const denied = fake({ rpc: { mission_reply: fail("42501", "x") } });
    expect(await replyMissionCore(denied.db, vi.fn(), "m1", "oui")).toMatchObject({ ok: false, status: 403 });
  });
  it("cancelMission calls mission_cancel and surfaces P0001", async () => {
    const f = fake({ rpc: { mission_cancel: ok([]) } });
    expect(await cancelMissionCore(f.db, "m1")).toEqual({ ok: true });
    expect(f.rpcCalls[0]).toEqual({ fn: "mission_cancel", args: { p_id: "m1" } });
    const refused = fake({ rpc: { mission_cancel: fail("P0001", "Seule une demande qui attend une réponse peut être annulée.") } });
    expect(await cancelMissionCore(refused.db, "m1")).toEqual({ ok: false, error: "Seule une demande qui attend une réponse peut être annulée." });
  });
});
