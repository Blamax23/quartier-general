import { describe, expect, it } from "vitest";
import { reportSchema, SIZE_LABEL, STATE_LABEL } from "@/data/missions";

describe("missions labels", () => {
  it("labels cover every state and size, in French", () => {
    expect(STATE_LABEL).toEqual({
      demandee: "Demandée",
      question: "Question",
      en_attente_maxime: "Attend Maxime",
      acceptee: "En file",
      refusee: "Refusée",
      en_cours: "En cours",
      terminee: "Terminée",
      echouee: "Échouée",
    });
    expect(SIZE_LABEL).toEqual({
      correction: "Correction de bug",
      petite: "Petite fonctionnalité",
      grosse: "Grosse fonctionnalité",
    });
  });
});

describe("reportSchema", () => {
  const ok = { summary: "Fait", files: ["a.ts"], to_verify: [], duration_s: 12 };
  it("accepts a valid report, failure optional", () => {
    expect(reportSchema.safeParse(ok).success).toBe(true);
    expect(reportSchema.safeParse({ ...ok, failure: "x" }).success).toBe(true);
  });
  it("rejects a report without summary", () => {
    const rest: Partial<typeof ok> = { ...ok };
    delete rest.summary;
    expect(reportSchema.safeParse(rest).success).toBe(false);
  });
});
