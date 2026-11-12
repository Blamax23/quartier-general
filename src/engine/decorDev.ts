import type { DecorKit } from "./decor";
import { ftx, pt, px, tq } from "./furniture";
import { P } from "./iso";
import { FL, bx, fr } from "./pixel";

/** Mobilier sur mesure de l'aile dev (CMO, CEO, web, IA, jeux, design, tests, veille, finance). */
export function decorDev({ I, light, env }: DecorKit): void {
  /* CMO : pile de magazines */
  I(36.2, 4.8, 0.9, 0.6, 10, (g) => {
    ["#b06cf0", "#ffffff", "#1d1d1f"].forEach((c, k) => bx(g, 36.25, 4.85, 0.8, 0.5, 1.5, k * 2, c));
  });

  /* CEO : coin salon, globe, cadre */
  I(45.3, 3.3, 1.6, 1.4, 14, (g) => {
    bx(g, 46.1, 3.4, 0.7, 0.7, 4, 0, "#6b2f2a");
    bx(g, 46.1, 3.4, 0.18, 0.7, 9, 4, "#6b2f2a");
    bx(g, 45.4, 4.2, 0.6, 0.4, 6, 0, "#3a2416", { t: "#5b3b28" });
    bx(g, 45.55, 4.3, 0.12, 0.12, 2, 6, "#ffffff");
  });
  I(41.3, 4.4, 0.6, 0.6, 24, (g) => {
    bx(g, 41.5, 4.6, 0.2, 0.2, 8, 0, "#5b3b28");
    const [X, Y] = pt(41.6, 4.7, 14);
    px(g, "#2f6fd6", X - 4, Y - 5, 9, 9);
    g.fillRect(X - 5, Y - 3, 11, 5);
    px(g, "#62b37c", X - 2, Y - 3, 3, 3);
    g.fillRect(X + 2, Y, 2, 2);
    px(g, "#c99a3a", X - 6, Y - 1, 1, 5);
  });
  I(44.1, 1.12, 1.8, 0.1, 40, (g) => {
    const F = FL(44.1, 1.17, 1.8, 0);
    fr(g, F, 0, 26, F.len, 12, "#c99a3a");
    fr(g, F, 1, 27, F.len - 2, 10, "#1d1b22");
    fr(g, F, 3, 29, 6, 6, "#e8734a");
    fr(g, F, 11, 29, 8, 3, "#4a8fe8");
  }, { bias: 0.02 });

  /* Studio Web : pouf */
  I(36.6, 12.0, 0.8, 0.6, 10, (g) => {
    bx(g, 36.65, 12.05, 0.7, 0.5, 4, 0, "#4a8fe8", { t: "#6aa6f0" });
    bx(g, 36.7, 12.1, 0.6, 0.25, 3, 4, "#4a8fe8");
  });

  /* Labo IA : néon GPU (les baies sont dans PROPS) */
  I(41.0, 8.12, 2.6, 0.1, 30, (g) => {
    const F = FL(41.0, 8.17, 2.6, 0);
    fr(g, F, 2, 13, F.len - 4, 11, "#1a1430");
    const cx = 12;
    for (let a = 0; a < 360; a += 15)
      fr(g, F, cx + Math.round(Math.cos((a * Math.PI) / 180) * 5), 18 + Math.round(Math.sin((a * Math.PI) / 180) * 3), 1, 1, "#ff7ad9");
    fr(g, F, cx, 15, 1, 7, "#c7b3ff");
    ftx(g, F, 19, 16, "GPU", "#c7b3ff");
  }, { bias: 0.04 });
  {
    const p = P(42.3, 8.2);
    light(p[0], p[1] - 18, 22, "#ff7ad9");
  }

  /* Atelier Jeux : borne d'arcade (4 images), pouf */
  I(35.2, 15.2, 0.7, 0.7, 34, (g, f) => {
    bx(g, 35.2, 15.2, 0.7, 0.7, 30, 0, "#1d1d1f", { l: "#e05a4f" });
    const F = FL(35.2, 15.9, 0.7, 0);
    fr(g, F, 1, 16, F.len - 2, 9, "#000000");
    fr(g, F, 2, 17, F.len - 4, 7, ["#2b5fb5", "#5a2bb5", "#b52b6b", "#2bb58a"][f]);
    fr(g, F, 3 + f, 19, 2, 2, "#f2c94c");
    fr(g, F, 1, 26, F.len - 2, 3, "#f2c94c");
    fr(g, F, 2, 11, 2, 1, "#ff4d4d");
    fr(g, F, 5, 11, 1, 1, "#4a8fe8");
  }, { frames: 4, frame: () => Math.floor(env.time() * 3) % 4, id: "arcade" });
  {
    const p = P(35.55, 15.9);
    light(p[0], p[1] - 21, 18, "#7fa8ff");
  }
  I(31.4, 18.5, 1.0, 0.9, 8, (g) => {
    bx(g, 31.45, 18.55, 0.9, 0.8, 5, 0, "#e05a4f", { t: "#f07a6f" });
    bx(g, 31.5, 18.6, 0.8, 0.3, 3, 5, "#e05a4f");
  });

  /* Design : chevalet (le nuancier est dans PROPS) */
  I(41.2, 18.7, 0.7, 0.7, 30, (g) => {
    const [X, Y] = pt(41.55, 19.05);
    g.fillStyle = "#8a5a3b";
    for (let k = 0; k < 22; k++) {
      g.fillRect(X - 5 + Math.floor(k / 5), Y - k, 1, 1);
      g.fillRect(X + 5 - Math.floor(k / 5), Y - k, 1, 1);
    }
    g.fillRect(X - 4, Y - 9, 9, 1);
    px(g, "#ffffff", X - 6, Y - 24, 13, 12);
    px(g, "#e85a9a", X - 4, Y - 22, 5, 5);
    px(g, "#4a8fe8", X, Y - 18, 5, 4);
    px(g, "#f2c94c", X - 3, Y - 16, 3, 3);
  });

  /* Tests : compteur « 0 BUG » (le canard est sur le bureau d'Ana) */
  I(43.2, 18.6, 1.75, 0.6, 24, (g) => {
    bx(g, 43.25, 18.65, 1.65, 0.5, 8, 0, "#3a3d46");
    bx(g, 43.3, 18.7, 1.6, 0.1, 12, 8, "#1d1d1f");
    const F = FL(43.3, 18.8, 1.6, 8);
    fr(g, F, 0, 0, F.len, 12, "#1d1d1f");
    ftx(g, F, 0, 4, "0 BUG", "#5bd36b");
  });

  /* Veille : télescope, pile de journaux */
  I(37.6, 22.0, 0.8, 0.8, 32, (g) => {
    const [X, Y] = pt(38.0, 22.4);
    g.fillStyle = "#3a3d46";
    for (let k = 0; k < 14; k++) {
      g.fillRect(X - 4 + Math.floor(k / 4), Y - k, 1, 1);
      g.fillRect(X + 4 - Math.floor(k / 4), Y - k, 1, 1);
      g.fillRect(X, Y - k, 1, 1);
    }
    g.fillStyle = "#d8d8d8";
    for (let k = 0; k < 12; k++) g.fillRect(X - 5 + k, Y - 14 - Math.floor(k / 2), 2, 3);
    px(g, "#4a8fe8", X + 6, Y - 21, 2, 2);
  });
  I(36.6, 24.2, 1.0, 0.6, 10, (g) => {
    for (let k = 0; k < 4; k++) tq(g, 36.7, 24.3, 37.4, 24.7, k * 1.5, k % 2 ? "#ffffff" : "#e9e4da", "#9a9a9a");
  });

  /* Finance : coffre, piles de pièces */
  I(46.2, 23.9, 0.7, 0.7, 16, (g) => {
    bx(g, 46.25, 23.95, 0.6, 0.6, 12, 0, "#5d646e");
    const F = FL(46.25, 24.55, 0.6, 0);
    fr(g, F, 1, 1, F.len - 2, 10, "#4a4f5c");
    fr(g, F, 3, 4, 3, 3, "#c0c0c0");
    fr(g, F, 4, 5, 1, 1, "#1d1d1f");
  });
  I(45.2, 24.4, 0.6, 0.5, 10, (g) => {
    for (let k = 0; k < 3; k++) {
      const [X, Y] = pt(45.3 + k * 0.15, 24.6);
      px(g, "#b8901a", X - 2, Y - 3 - k * 2, 5, 3 + k * 2);
      px(g, "#f2c94c", X - 1, Y - 3 - k * 2, 3, 1);
    }
  });
}
