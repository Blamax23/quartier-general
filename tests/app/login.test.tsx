import "../ui/setup";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const signIn = vi.fn();
const router = { replace: vi.fn(), refresh: vi.fn() };
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: { signInWithPassword: signIn } }) }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const { LoginForm, loginErrorMessage } = await import("@/app/login/LoginForm");

function submit() {
  render(<LoginForm />);
  fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: " maxime@example.test " } });
  fireEvent.change(screen.getByLabelText("Mot de passe"), { target: { value: "secret" } });
  fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));
}

const BAD = "Identifiants incorrects";
const NET = "Connexion au serveur impossible, réessaie.";
const RATE = "Trop de tentatives, attends une minute avant de réessayer.";

describe("loginErrorMessage", () => {
  it("separates bad credentials, rate limit and network or server failures", () => {
    expect(loginErrorMessage({ status: 400, code: "invalid_credentials", name: "AuthApiError" })).toBe(BAD);
    expect(loginErrorMessage({ status: 400, name: "AuthApiError" })).toBe(BAD);
    expect(loginErrorMessage({ status: 429, code: "over_request_rate_limit", name: "AuthApiError" })).toBe(RATE);
    expect(loginErrorMessage({ code: "over_request_rate_limit" })).toBe(RATE);
    expect(loginErrorMessage({ status: 0, name: "AuthRetryableFetchError" })).toBe(NET);
    expect(loginErrorMessage({ status: 503, name: "AuthRetryableFetchError" })).toBe(NET);
    expect(loginErrorMessage({ status: 500, name: "AuthUnknownError" })).toBe(NET);
    expect(loginErrorMessage({ name: "AuthRetryableFetchError" })).toBe(NET);
    expect(loginErrorMessage(new TypeError("Failed to fetch"))).toBe(NET);
  });
});

describe("LoginForm", () => {
  beforeEach(() => {
    signIn.mockReset();
    router.replace.mockReset();
    router.refresh.mockReset();
  });

  it("signs in with the trimmed e-mail and goes home", async () => {
    signIn.mockResolvedValue({ error: null });
    submit();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
    expect(signIn).toHaveBeenCalledWith({ email: "maxime@example.test", password: "secret" });
    expect(router.refresh).toHaveBeenCalled();
  });

  it("bad credentials: « Identifiants incorrects », button usable again", async () => {
    signIn.mockResolvedValue({ error: { status: 400, code: "invalid_credentials", name: "AuthApiError" } });
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(BAD);
    expect(screen.getByRole("button", { name: "Se connecter" })).toBeEnabled();
  });

  it("rate limit (429) says to wait", async () => {
    signIn.mockResolvedValue({ error: { status: 429, code: "over_request_rate_limit", name: "AuthApiError" } });
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(RATE);
    expect(screen.getByRole("button", { name: "Se connecter" })).toBeEnabled();
  });

  it("network or server error returned by the client", async () => {
    signIn.mockResolvedValue({ error: { status: 0, name: "AuthRetryableFetchError" } });
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(NET);
    expect(screen.getByRole("button", { name: "Se connecter" })).toBeEnabled();
  });

  it("a thrown error never leaves the button disabled", async () => {
    signIn.mockRejectedValue(new TypeError("Failed to fetch"));
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(NET);
    expect(screen.getByRole("button", { name: "Se connecter" })).toBeEnabled();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
