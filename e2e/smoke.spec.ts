import { expect, test } from "@playwright/test";

// Identifiants éphémères créés par e2e/global-setup.ts (transmis par l'environnement du processus, jamais écrits).
const email = () => process.env.E2E_EMAIL ?? "";
const password = () => process.env.E2E_PASSWORD ?? "";

test("sans session, / redirige vers /login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});

test("la page de connexion est noindex", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
});

test("connexion, rendu, fenêtre d'outil et déconnexion", async ({ page }) => {
  test.skip(!email(), "E2E_EMAIL / E2E_PASSWORD absents : global-setup n'a pas créé l'utilisateur de test.");
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email());
  await page.getByLabel("Mot de passe").fill(password());
  await page.getByRole("button", { name: "Se connecter" }).click();

  await expect(page.locator("canvas").first()).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Quartier Général" })).toBeVisible();
  await page.waitForTimeout(10_000);
  expect(errors, `erreurs console :\n${errors.join("\n")}`).toEqual([]);

  await expect(page.getByText("Toi", { exact: true })).toHaveCount(0);
  expect(await page.locator("body").innerText()).not.toMatch(/\bToi\b/);

  await page.locator("[data-tool]").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Fermer" }).click();

  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/login$/);
});
