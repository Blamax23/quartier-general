import { describe, expect, it, vi } from "vitest";
import { createDispatch } from "@/lib/github/dispatch";

const input = { missionId: "m1", token: "tok", mode: "dev" as const };

describe("createDispatch", () => {
  it("posts workflow_dispatch with ref main and inputs mission_id/token/mode", async () => {
    const fetchFn = vi.fn().mockResolvedValue({ status: 204 });
    const dispatch = createDispatch({ QG_GITHUB_DISPATCH_TOKEN: "gh" } as never, fetchFn as never);
    expect(await dispatch(input)).toBe(true);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("https://api.github.com/repos/Blamax23/qg-runner/actions/workflows/mission.yml/dispatches");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer gh");
    expect(init.headers.Accept).toBe("application/vnd.github+json");
    expect(JSON.parse(init.body)).toEqual({ ref: "main", inputs: { mission_id: "m1", token: "tok", mode: "dev" } });
  });
  it("uses QG_RUNNER_REPO when set", async () => {
    const fetchFn = vi.fn().mockResolvedValue({ status: 204 });
    await createDispatch({ QG_GITHUB_DISPATCH_TOKEN: "gh", QG_RUNNER_REPO: "o/r" } as never, fetchFn as never)(input);
    expect(fetchFn.mock.calls[0][0]).toContain("/repos/o/r/");
  });
  it("returns false without QG_GITHUB_DISPATCH_TOKEN and never calls fetch", async () => {
    const fetchFn = vi.fn();
    expect(await createDispatch({} as never, fetchFn as never)(input)).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
  });
  it("returns false on non-204 and on fetch rejection", async () => {
    const env = { QG_GITHUB_DISPATCH_TOKEN: "gh" } as never;
    expect(await createDispatch(env, vi.fn().mockResolvedValue({ status: 404 }) as never)(input)).toBe(false);
    expect(await createDispatch(env, vi.fn().mockRejectedValue(new Error("net")) as never)(input)).toBe(false);
  });
});
