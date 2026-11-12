import type { DecorKit } from "./decor";
import { ftx, pt, px, tq } from "./furniture";
import { P, up } from "./iso";
import { FL, FR, bx, fr, poly } from "./pixel";

/** Mobilier sur mesure des espaces communs : café, cuisine, détente, toilettes, imprimante, box d'appel. */
export function decorCommon({ I, env }: DecorKit): void {
  // Les sélecteurs d'image relisent env.flags à chaque appel (l'objet peut être remplacé).

  /* Café : comptoir et machine (vapeur quand occupée), ardoise, fontaine, mange-debout, tabourets */
  I(19.8, 1.15, 5.6, 0.9, 22, (g, f) => {
    bx(g, 19.8, 1.15, 5.6, 0.9, 9, 0, "#8a5a3b", { t: "#e9e4da" });
    const F = FL(19.8, 2.05, 5.6, 0);
    for (let i = 2; i < F.len; i += 8) fr(g, F, i, 2, 6, 5, "#7a4f30");
    bx(g, 20.6, 1.25, 0.8, 0.6, 12, 9, "#3b3b44");
    const G = FL(20.6, 1.85, 0.8, 9);
    fr(g, G, 2, 6, 5, 3, "#1d1d1f");
    fr(g, G, 6, 10, 2, 1, f ? "#5bd36b" : "#ff4d4d");
    bx(g, 20.85, 1.65, 0.12, 0.12, 2, 9, "#ffffff");
    ["#ffffff", "#e8734a", "#4a8fe8", "#ffffff"].forEach((c, k) => bx(g, 22.2 + k * 0.25, 1.4, 0.12, 0.12, 3, 9, c));
    bx(g, 23.6, 1.3, 0.9, 0.5, 2, 9, "#c8955f");
    for (let k = 0; k < 3; k++) bx(g, 23.7 + k * 0.25, 1.4, 0.18, 0.18, 2, 11, "#d9b26a");
  }, { frames: 2, frame: () => (env.flags.cafe ? 1 : 0), id: "cafe:machine" });
  I(25.0, 1.1, 2.4, 0.1, 52, (g) => {
    const F = FL(25.0, 1.15, 2.4, 0);
    fr(g, F, 0, 30, F.len, 16, "#2a2a2a");
    fr(g, F, 1, 31, F.len - 2, 14, "#2f3d34");
    ftx(g, F, 3, 40, "CAFÉ 1€", "#f3e9d2");
    ftx(g, F, 3, 33, "THÉ  1€", "#f3e9d2");
  }, { bias: -0.5 });
  I(26.8, 1.2, 0.8, 0.8, 30, (g) => {
    bx(g, 26.85, 1.25, 0.7, 0.7, 14, 0, "#e9eef2");
    bx(g, 26.95, 1.35, 0.5, 0.5, 10, 14, "#7fd0ff", { ol: "#3a8fc0" });
    fr(g, FL(26.85, 1.95, 0.7, 0), 2, 8, 3, 2, "#3a8fc0");
  });
  I(24.2, 3.8, 1.2, 1.0, 16, (g) => {
    bx(g, 24.5, 4.0, 0.12, 0.12, 3, 14, "#ffffff");
    bx(g, 24.9, 4.4, 0.12, 0.12, 3, 14, "#e8734a");
  }, { bias: 0.1 });
  for (const [u, v] of [[23.9, 4.9], [25.0, 5.0]]) {
    I(u, v, 0.35, 0.35, 12, (g) => {
      bx(g, u + 0.13, v + 0.13, 0.08, 0.08, 8, 0, "#3a3d46");
      bx(g, u, v, 0.35, 0.35, 2, 8, "#e8734a");
    });
  }

  /* Cuisine : frigo (lumière quand ouvert), plan de travail avec micro-ondes et évier, corbeille de fruits, poubelle */
  I(27.1, 8.2, 1.2, 1.0, 34, (g, f) => {
    bx(g, 27.1, 8.2, 1.2, 1.0, 30, 0, "#e3e8ee");
    const F = FL(27.1, 9.2, 1.2, 0);
    fr(g, F, 1, 18, F.len - 2, 1, "#9aa3ad");
    fr(g, F, F.len - 3, 8, 1, 6, "#7d8590");
    fr(g, F, F.len - 3, 22, 1, 4, "#7d8590");
    fr(g, F, 3, 24, 2, 2, "#e05a4f");
    fr(g, F, 6, 21, 2, 2, "#4a8fe8");
    fr(g, F, 4, 12, 3, 3, "#f2c94c");
    if (f) fr(g, F, 1, 1, F.len - 2, 17, "#fff7c2");
  }, { frames: 2, frame: () => (env.flags.frigo ? 1 : 0), id: "cuisine:frigo" });
  I(21.0, 8.2, 5.0, 0.9, 20, (g, f) => {
    bx(g, 21.0, 8.2, 5.0, 0.9, 9, 0, "#e9e4da", { t: "#9aa3ad" });
    const F = FL(21.0, 9.1, 5.0, 0);
    for (let i = 2; i < F.len; i += 10) {
      fr(g, F, i, 2, 8, 6, "#ffffff");
      fr(g, F, i + 6, 5, 1, 1, "#7d8590");
    }
    bx(g, 22.2, 8.3, 0.9, 0.6, 7, 9, "#55555f");
    const G = FL(22.2, 8.9, 0.9, 9);
    fr(g, G, 1, 1, 7, 5, f ? "#ffcf6b" : "#2a2a33");
    fr(g, G, 9, 2, 1, 3, "#9aa3ad");
    tq(g, 24.2, 8.35, 25.3, 8.85, 9, "#c7d0da", "#7d8590");
    tq(g, 24.3, 8.45, 25.2, 8.75, 8.8, "#9ec4de");
    bx(g, 24.7, 8.3, 0.08, 0.08, 5, 9, "#c0c0c0");
    bx(g, 25.5, 8.35, 0.3, 0.3, 4, 9, "#ffffff");
  }, { frames: 2, frame: () => (env.flags.micro ? 1 : 0), id: "cuisine:micro" });
  I(22.4, 10.6, 3.8, 1.5, 14, (g) => {
    const [X, Y] = pt(24.3, 11.35, 10);
    px(g, "#8a5a3b", X - 5, Y - 2, 11, 3);
    px(g, "#e05a4f", X - 3, Y - 4, 3, 3);
    px(g, "#f2c94c", X + 1, Y - 5, 3, 3);
    px(g, "#62b37c", X - 1, Y - 6, 2, 2);
    bx(g, 22.8, 11.0, 0.25, 0.25, 1, 10, "#ffffff");
    bx(g, 25.4, 11.2, 0.25, 0.25, 1, 10, "#ffffff");
  }, { bias: 0.15 });
  I(27.6, 12.9, 0.5, 0.5, 10, (g) => {
    bx(g, 27.65, 12.95, 0.4, 0.4, 8, 0, "#62b37c");
    bx(g, 27.65, 12.95, 0.4, 0.4, 1, 8, "#3a3d46");
  });

  /* Détente : babyfoot, canapé, pouf, télé */
  I(21.0, 16.4, 2.6, 1.3, 14, (g) => {
    for (const [u, v] of [[21.1, 16.5], [23.4, 16.5], [21.1, 17.5], [23.4, 17.5]]) bx(g, u, v, 0.12, 0.12, 6, 0, "#3a3d46");
    bx(g, 21.0, 16.4, 2.6, 1.3, 4, 6, "#2f7a3e", { t: "#3f9a52" });
    tq(g, 21.2, 16.6, 23.4, 17.5, 10, "#5fbf6b");
    for (let k = 0; k < 5; k++) {
      const u = 21.4 + k * 0.45;
      poly(g, [up(P(u, 16.3), 11), up(P(u, 17.8), 11)], null, "#c0c0c0");
      const [X, Y] = pt(u, 16.6 + (k % 2) * 0.6, 11);
      px(g, k % 2 ? "#4a8fe8" : "#e05a4f", X - 1, Y - 2, 2, 3);
    }
    const [X, Y] = pt(22.3, 17.0, 11);
    px(g, "#ffffff", X, Y - 1, 2, 2);
  });
  I(25.6, 15.7, 2.6, 0.9, 16, (g) => {
    bx(g, 25.6, 15.7, 2.6, 0.9, 5, 0, "#c0604b");
    bx(g, 25.6, 15.7, 2.6, 0.28, 9, 5, "#c0604b");
    bx(g, 25.6, 15.9, 0.25, 0.7, 4, 5, "#a84f3c");
    bx(g, 27.95, 15.9, 0.25, 0.7, 4, 5, "#a84f3c");
    bx(g, 26.0, 15.95, 0.45, 0.35, 4, 5, "#f2c94c");
  });
  I(27.5, 18.7, 0.8, 0.8, 9, (g) => {
    bx(g, 27.55, 18.75, 0.7, 0.7, 5, 0, "#4a8fe8", { t: "#6aa6f0" });
    bx(g, 27.6, 18.8, 0.6, 0.3, 3, 5, "#4a8fe8");
  });
  I(24.3, 15.7, 0.9, 0.4, 24, (g) => {
    bx(g, 24.3, 15.7, 0.9, 0.35, 7, 0, "#3a3d46");
    bx(g, 24.35, 15.75, 0.8, 0.08, 10, 9, "#1d1d1f");
    const F = FL(24.35, 15.83, 0.8, 9);
    fr(g, F, 1, 1, F.len - 2, 8, "#2b5fb5");
    fr(g, F, 3, 3, 3, 3, "#62b37c");
  });

  /* Toilettes : cuvette, cloison, lavabo et miroir, voyant libre / occupé */
  I(19.7, 23.9, 0.9, 0.9, 16, (g) => {
    bx(g, 19.75, 24.45, 0.8, 0.3, 12, 0, "#f4f4f4");
    bx(g, 19.85, 23.95, 0.6, 0.55, 6, 0, "#f4f4f4");
    tq(g, 19.95, 24.0, 20.35, 24.4, 6, "#cfe3ee");
  });
  I(19.6, 22.9, 1.2, 0.08, 24, (g) => bx(g, 19.6, 22.9, 1.2, 0.08, 22, 0, "#d8dee8"), { bias: 0.3 });
  I(22.1, 23.9, 0.7, 0.6, 24, (g) => {
    bx(g, 22.15, 23.95, 0.6, 0.5, 9, 0, "#e9eef2");
    tq(g, 22.25, 24.05, 22.65, 24.35, 9, "#9ec4de");
    bx(g, 22.4, 24.3, 0.08, 0.08, 4, 9, "#c0c0c0");
    bx(g, 22.75, 23.95, 0.06, 0.5, 12, 10, "#c8d6e0");
  });
  I(21.15, 21.42, 0.85, 0.1, 32, (g, f) => {
    const F = FL(21.15, 21.47, 0.85, 0);
    fr(g, F, 1, 16, 4, 3, f ? "#ff4d4d" : "#3ecf6a");
    fr(g, F, 0, 15, 6, 1, "#2f3b48");
  }, { frames: 2, frame: () => (env.flags.wc ? 1 : 0), bias: 0.05, id: "wc:light" });

  /* Imprimante (feuille qui sort quand on imprime) et ramettes */
  I(23.7, 23.4, 1.6, 1.1, 22, (g, f) => {
    bx(g, 23.7, 23.4, 1.6, 1.1, 12, 0, "#c9ccd2");
    bx(g, 23.8, 23.5, 1.4, 0.9, 3, 12, "#9aa3ad");
    const F = FL(23.7, 24.5, 1.6, 0);
    fr(g, F, 2, 3, F.len - 4, 1, "#7d8590");
    fr(g, F, F.len - 5, 8, 2, 1, f ? "#5bd36b" : "#3ecf6a");
    tq(g, 24.0, 24.5, 25.0, 24.85, 6, "#ffffff", "#b8b8b8");
    if (f) tq(g, 24.1, 24.5, 24.9, 25.0, 7, "#ffffff", "#9a9a9a");
  }, { frames: 2, frame: () => (env.flags.print ? 1 : 0), id: "print" });
  I(25.2, 21.7, 0.5, 0.5, 14, (g) => {
    bx(g, 25.2, 21.7, 0.5, 0.45, 8, 0, "#7d8590");
    for (let k = 0; k < 3; k++) tq(g, 25.25, 21.75, 25.65, 22.1, 8 + k, "#ffffff", "#c8c8c8");
  });

  /* Box d'appel : tablette et panneau acoustique (la chaise est dans PROPS) */
  I(26.6, 24.3, 1.6, 0.5, 12, (g) => bx(g, 26.6, 24.3, 1.6, 0.45, 9, 0, "#5a6a80"));
  I(26.4, 21.6, 0.1, 3.2, 26, (g) => {
    const F = FR(26.42, 21.7, 3.0, 0);
    for (let i = 2; i < F.len - 2; i += 6) fr(g, F, i, 4, 4, 16, "#4f5f75");
  }, { bias: 0.05 });
}
