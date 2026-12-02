import { expect, test, type Page } from "@playwright/test";
import { adminClient, localEnv } from "../tests/support/testUsers";

// Identifiants éphémères créés par e2e/global-setup.ts (compte « maxime », aile dev).
const email = () => process.env.E2E_EMAIL ?? "";
const password = () => process.env.E2E_PASSWORD ?? "";

/** 16 caractères accentués acceptés par validateName (lettres de la police pixel). */
const LONG_NAME = "Ève-Éléonore-Maë";
const AGENT = "hugo";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email());
  await page.getByLabel("Mot de passe").fill(password());
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("navigation", { name: "Quartier Général" })).toBeVisible();
}

test.describe("fiche agent et cadrage", () => {
  test.skip(() => !email(), "E2E_EMAIL / E2E_PASSWORD absents : global-setup n'a pas créé l'utilisateur de test.");

  let before: string | null = null;
  test.beforeAll(async () => {
    const { data } = await adminClient(localEnv()).from("agent_overrides").select("name").eq("agent_id", AGENT).single();
    before = (data?.name as string | null) ?? null;
  });
  // filet de sécurité : le prénom d'origine revient même si le test échoue en route
  test.afterAll(async () => {
    await adminClient(localEnv()).from("agent_overrides").update({ name: before }).eq("agent_id", AGENT);
  });

  test("aucun texte français n'est tronqué dans la fiche (prénom de 16 caractères accentués)", async ({ page }) => {
    expect([...LONG_NAME]).toHaveLength(16);
    await login(page);

    await page.getByRole("button", { name: /Équipe/ }).click();
    const current = before ?? "Hugo";
    await page.getByRole("button", { name: `Renommer ${current}` }).click();
    const panel = page.locator(".hq-panel");
    await panel.getByLabel("Nouveau prénom").fill(LONG_NAME);
    await panel.getByRole("button", { name: "Enregistrer" }).click();
    await expect(panel.getByRole("heading", { name: LONG_NAME })).toBeVisible();

    const clipped = await panel.evaluate((root) =>
      [root, ...root.querySelectorAll("*")]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => `${el.tagName.toLowerCase()}.${el.className} « ${(el.textContent ?? "").trim().slice(0, 40)} » ${el.scrollWidth}>${el.clientWidth}`),
    );
    expect(clipped, `éléments débordants dans la fiche :\n${clipped.join("\n")}`).toEqual([]);

    // retour au prénom d'origine par l'interface
    await panel.getByRole("button", { name: "Renommer" }).click();
    await panel.getByLabel("Nouveau prénom").fill(current);
    await panel.getByRole("button", { name: "Enregistrer" }).click();
    await expect(panel.getByRole("heading", { name: current })).toBeVisible();
  });

  test("hors plein écran, le bureau tient dans une fenêtre 1920 × 970 avec ses commandes visibles", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 970 });
    await login(page);
    const canvas = page.locator(".qg-office canvas");
    await expect(canvas).toBeVisible();
    const box = (await canvas.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(970 + 1);
    expect(box.width).toBeGreaterThanOrEqual(1900);
    for (const target of [page.getByRole("button", { name: /Plein écran/ }), page.getByRole("log", { name: "Fil du bureau" })]) {
      await expect(target).toBeInViewport({ ratio: 1 });
    }
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(970);
  });

  test("sa propre fiche propose « Écrire à Maxime » avec Urgent et Ordre only, sans débordement (rien n'est envoyé)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page);
    await expect(page.getByRole("button", { name: /Demander/ })).toHaveCount(0);
    await page.getByRole("button", { name: /Équipe/ }).click();
    await page.getByRole("menu", { name: "Équipe" }).getByRole("menuitem", { name: /Maxime/ }).click();
    const panel = page.locator(".hq-panel");
    const form = panel.getByRole("form", { name: "Écrire à Maxime" });
    await expect(form).toBeVisible();
    await form.getByLabel("Directive").fill("Corriger une faute dans le titre de la page d'accueil");
    await form.getByLabel("Ordre only").check();
    await expect(form.getByText(/sans développement ni PR/)).toBeVisible();
    await expect(form.getByRole("button", { name: "Envoyer" })).toBeEnabled();
    await form.scrollIntoViewIfNeeded();
    const clipped = await form.evaluate((root) =>
      [root, ...root.querySelectorAll("*")]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => `${el.tagName.toLowerCase()}.${el.className} ${el.scrollWidth}>${el.clientWidth}`),
    );
    expect(clipped, `éléments débordants dans le formulaire :\n${clipped.join("\n")}`).toEqual([]);
    await panel.screenshot({ path: "test-results/fiche-ecrire-a-maxime.png" });
    // une autre fiche n'a pas de zone d'écriture
    await page.getByRole("button", { name: /Équipe/ }).click();
    await page.getByRole("menu", { name: "Équipe" }).getByRole("menuitem", { name: /Adrien/ }).click();
    await expect(panel.getByRole("form", { name: /^Écrire à/ })).toHaveCount(0);
  });

  test("la discussion affiche les bulles et la question en attente passe le champ en réponse (rien n'est envoyé)", async ({ page }) => {
    const admin = adminClient(localEnv());
    const what = "[qg-test] Créer une maquette pour la page produits";
    const ins = await admin
      .from("missions")
      .insert({ author_agent: "maxime", project_id: "adrille-rallye", what, state: "question", questions_count: 1 })
      .select("id")
      .single();
    expect(ins.error).toBeNull();
    const id = ins.data!.id as string;
    try {
      const rows = [
        { sender: "humain", text: what },
        { sender: "agent", text: "Visuel seul ou page codée ?" },
      ].map((r) => ({ ...r, mission_id: id, agent_id: "maxime" }));
      expect((await admin.from("mission_messages").insert(rows)).error).toBeNull();

      await page.setViewportSize({ width: 1440, height: 900 });
      await login(page);
      await page.getByRole("button", { name: /Équipe/ }).click();
      await page.getByRole("menu", { name: "Équipe" }).getByRole("menuitem", { name: /Maxime/ }).click();
      const chat = page.getByRole("region", { name: "Discussion avec Maxime" });
      const log = chat.getByRole("log", { name: "Messages avec Maxime" });
      await expect(log.getByText("Visuel seul ou page codée ?")).toBeVisible();
      await expect(log.getByText("Adrille Rallye")).toBeVisible();
      const form = chat.getByRole("form", { name: "Écrire à Maxime" });
      await expect(form.getByLabel("Ta réponse")).toBeVisible();
      await expect(form.getByLabel("Projet")).toHaveCount(0);
      await expect(form.getByRole("button", { name: "Annuler la demande" })).toBeVisible();
      await form.getByLabel("Ta réponse").fill("Page codée, mobile d'abord");
      await chat.scrollIntoViewIfNeeded();
      const clipped = await chat.evaluate((root) =>
        [root, ...root.querySelectorAll("*")]
          .filter((el) => !el.matches("ol.msgs") && el.scrollWidth > el.clientWidth + 1)
          .map((el) => `${el.tagName.toLowerCase()}.${el.className} ${el.scrollWidth}>${el.clientWidth}`),
      );
      expect(clipped, `éléments débordants :\n${clipped.join("\n")}`).toEqual([]);
      await chat.screenshot({ path: "test-results/discussion-question.png" });
    } finally {
      await admin.from("missions").delete().eq("id", id);
    }
  });

  test("« Gérer les projets » liste les projets sans débordement (rien n'est modifié)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page);
    await page.getByRole("button", { name: /^Missions/ }).click();
    await page.getByRole("button", { name: "Gérer les projets" }).click();
    const list = page.getByRole("region", { name: "Projets" });
    await expect(list.getByText("Blamax23/ARWebsite · main")).toBeVisible();
    await expect(list.getByText("AR-eggs", { exact: true })).toBeVisible();
    const clipped = await list.evaluate((root) =>
      [root, ...root.querySelectorAll("*")]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => `${el.tagName.toLowerCase()}.${el.className} ${el.scrollWidth}>${el.clientWidth}`),
    );
    expect(clipped, `éléments débordants :\n${clipped.join("\n")}`).toEqual([]);
    await page.locator(".hq-missions").screenshot({ path: "test-results/gerer-les-projets.png" });
    await list.getByRole("button", { name: "Modifier Site du studio" }).click();
    await expect(page.getByRole("form", { name: "Modifier Site du studio" })).toBeVisible();
    await page.locator(".hq-missions").screenshot({ path: "test-results/modifier-un-projet.png" });
  });
});
