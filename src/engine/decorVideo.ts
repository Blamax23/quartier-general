import type { DecorKit } from "./decor";
import { ftx, pt, px } from "./furniture";
import { P } from "./iso";
import { FL, bx, fr } from "./pixel";

/** Mobilier sur mesure de l'aile vidéo (Adrien, terrain, dérush, ventes, compta, montage, réseaux) et du parking. */
export function decorVideo({ I, light, env }: DecorKit): void {
  /* Adrien : mur d'écrans (calendrier des rallyes), drapeau à damier, trophées */
  I(3.6, 1.12, 3.0, 0.2, 24, (g, f) => {
    bx(g, 4.9, 1.12, 0.1, 0.1, 8, 0, "#3a3d46");
    bx(g, 3.6, 1.12, 3.0, 0.15, 13, 8, "#1d1d1f");
    const F = FL(3.6, 1.27, 3.0, 8);
    fr(g, F, 1, 1, 17, 11, "#ffffff");
    for (let a = 0; a < 5; a++)
      for (let b = 0; b < 2; b++) fr(g, F, 2 + a * 3, 2 + b * 3, 2, 2, (a * b + f) % 5 === 1 ? "#e8734a" : "#cfd8e3");
    ftx(g, F, 2, 7, "MAI", "#c0392b");
    fr(g, F, 19, 1, 16, 11, "#0f1b2d");
    fr(g, F, 20, 5, 14, 6, "#4a8fe8");
    fr(g, F, 23, 6, 6, 3, "#f4f4f4");
    fr(g, F, 22, 6, 2, 2, "#1d1d1f");
    fr(g, F, 28, 6, 2, 2, "#1d1d1f");
    fr(g, F, 20, 2, 14, 2, "#e8734a");
  }, { frames: 2, frame: () => Math.floor(env.time() / 3) % 2, id: "adrien:screens" });
  I(6.2, 4.2, 0.4, 0.4, 30, (g) => {
    bx(g, 6.33, 4.33, 0.08, 0.08, 22, 0, "#d8d8d8");
    const [X, Y] = pt(6.4, 4.4, 22);
    for (let a = 0; a < 4; a++)
      for (let b = 0; b < 3; b++) px(g, (a + b) % 2 ? "#1d1d1f" : "#ffffff", X + a * 2, Y + b * 2 - 4 + Math.floor(a / 2), 2, 2);
  });
  // trophées sur la bibliothèque (posée en PROPS à 1.2,1.15, haute de 22 px)
  I(1.25, 1.2, 1.5, 0.4, 32, (g) => {
    for (const [u, big] of [[1.45, 0], [1.95, 1], [2.45, 0]] as const) {
      const [X, Y] = pt(u, 1.4, 22);
      px(g, "#5a3d2b", X - 2, Y - 1, 5, 2);
      px(g, "#f2c94c", X - (big ? 3 : 2), Y - (big ? 8 : 6), big ? 7 : 5, big ? 5 : 4);
      g.fillRect(X, Y - 3, 1, 2);
      px(g, "#fff3b0", X - 1, Y - (big ? 8 : 6), 1, 2);
    }
  }, { bias: 0.05 });

  /* Terrain : étagère à caméras, trépied, sacs */
  I(13.2, 1.12, 3.5, 0.5, 28, (g) => {
    bx(g, 13.2, 1.12, 3.5, 0.45, 2, 14, "#8a5a3b");
    bx(g, 13.2, 1.12, 3.5, 0.45, 2, 24, "#8a5a3b");
    bx(g, 13.25, 1.15, 0.08, 0.4, 24, 0, "#5a3d2b");
    bx(g, 16.6, 1.15, 0.08, 0.4, 24, 0, "#5a3d2b");
    for (let k = 0; k < 4; k++) {
      bx(g, 13.5 + k * 0.8, 1.2, 0.4, 0.25, 4, 16, "#1d1d1f");
      bx(g, 13.9 + k * 0.8, 1.25, 0.12, 0.12, 2, 17, "#3a3d46");
    }
    for (let k = 0; k < 3; k++) bx(g, 13.6 + k * 1.1, 1.2, 0.6, 0.3, 5, 0, "#e8734a");
  });
  I(16.1, 4.3, 0.6, 0.6, 34, (g) => {
    const [X, Y] = pt(16.4, 4.6);
    g.fillStyle = "#3a3d46";
    g.fillRect(X - 5, Y - 1, 1, 1);
    g.fillRect(X + 5, Y - 1, 1, 1);
    for (let k = 0; k < 20; k++) {
      g.fillRect(X - 5 + Math.floor(k / 4), Y - k, 1, 1);
      g.fillRect(X + 5 - Math.floor(k / 4), Y - k, 1, 1);
    }
    g.fillRect(X, Y - 20, 1, 20);
    px(g, "#1d1d1f", X - 4, Y - 27, 9, 6);
    px(g, "#3a3d46", X + 5, Y - 26, 3, 4);
    px(g, "#ff4d4d", X - 3, Y - 26, 1, 1);
  });
  I(8.3, 4.5, 1.4, 0.7, 10, (g) => {
    bx(g, 8.3, 4.5, 0.6, 0.6, 6, 0, "#1d1d1f", { t: "#2a2d36" });
    bx(g, 9.0, 4.6, 0.6, 0.5, 5, 0, "#e8734a");
    bx(g, 8.4, 4.6, 0.4, 0.4, 3, 6, "#7d8590");
  });

  /* Dérush : table aux cartes SD */
  I(5.35, 10.65, 1.2, 0.7, 12, (g) => {
    ["#2f6fd6", "#e05a4f", "#2f6fd6", "#1d1d1f"].forEach((c, k) => bx(g, 5.45 + k * 0.27, 10.75, 0.2, 0.3, 2, 8, c));
    bx(g, 5.5, 11.1, 0.5, 0.3, 3, 8, "#1d1d1f");
  }, { bias: 0.2 });

  /* Ventes : fauteuil */
  I(8.3, 12.0, 0.7, 0.6, 16, (g) => {
    bx(g, 8.35, 12.05, 0.6, 0.5, 8, 0, "#7a2f2a");
    bx(g, 8.35, 12.05, 0.6, 0.12, 8, 8, "#7a2f2a");
  });

  /* Compta : coffre-fort */
  I(16.1, 10.6, 0.7, 0.6, 14, (g) => {
    bx(g, 16.1, 10.6, 0.7, 0.6, 12, 0, "#4a4f5c");
    const F = FL(16.1, 11.2, 0.7, 0);
    fr(g, F, 2, 3, 4, 6, "#3a3d46");
    fr(g, F, 3, 5, 2, 2, "#c0c0c0");
  });

  /* Montage : canapé, écran de visionnage, enceinte, clap */
  I(1.4, 18.4, 2.4, 0.9, 14, (g) => {
    bx(g, 1.4, 18.4, 2.4, 0.9, 5, 0, "#3b3546");
    bx(g, 1.4, 18.4, 2.4, 0.25, 7, 5, "#3b3546");
    bx(g, 1.4, 18.6, 0.25, 0.7, 3, 5, "#3b3546");
    bx(g, 3.55, 18.6, 0.25, 0.7, 3, 5, "#3b3546");
  });
  I(6.2, 15.15, 2.2, 0.4, 30, (g) => {
    bx(g, 7.2, 15.3, 0.12, 0.12, 12, 0, "#3a3d46");
    bx(g, 6.3, 15.2, 2.0, 0.12, 14, 12, "#1d1d1f");
    const F = FL(6.3, 15.32, 2.0, 12);
    fr(g, F, 1, 1, 22, 12, "#2b5fb5");
    fr(g, F, 3, 3, 8, 6, "#e8734a");
    fr(g, F, 13, 4, 8, 2, "#f2c94c");
    fr(g, F, 13, 7, 6, 2, "#62b37c");
  });
  I(1.2, 15.2, 0.5, 0.4, 24, (g) => {
    bx(g, 1.2, 15.2, 0.4, 0.3, 22, 0, "#1d1d1f");
    const F = FL(1.2, 15.5, 0.4, 0);
    for (let j = 4; j < 20; j += 7) {
      fr(g, F, 1, j, 3, 3, "#3a3d46");
      fr(g, F, 2, j + 1, 1, 1, "#7d8590");
    }
  });
  I(4.3, 15.12, 1.0, 0.1, 30, (g) => {
    const F = FL(4.3, 15.2, 1.0, 0);
    fr(g, F, 0, 16, 12, 9, "#1d1d1f");
    for (let i = 0; i < 12; i += 2) fr(g, F, i, 22, 1, 3, "#ffffff");
    ftx(g, F, 2, 17, "A1", "#ffffff");
  }, { bias: 0.03 });

  /* Réseaux : ring light, néon LIVE, pouf, plaque */
  I(13.0, 15.6, 0.8, 0.8, 34, (g) => {
    const [X, Y] = pt(13.4, 16.0);
    px(g, "#3a3d46", X, Y - 22, 1, 22);
    g.fillRect(X - 4, Y - 1, 9, 1);
    g.fillStyle = "#fff7d6";
    for (let a = 0; a < 360; a += 12)
      g.fillRect(X + Math.round(Math.cos((a * Math.PI) / 180) * 6), Y - 29 + Math.round(Math.sin((a * Math.PI) / 180) * 6), 1, 1);
    px(g, "#1d1d1f", X - 1, Y - 31, 3, 5);
    px(g, "#7fd0ff", X, Y - 30, 1, 3);
  });
  {
    const p = P(13.4, 16);
    light(p[0], p[1] - 29, 22, "#fff3c4");
  }
  I(15.4, 15.12, 1.5, 0.1, 30, (g) => {
    const F = FL(15.4, 15.2, 1.5, 0);
    fr(g, F, 0, 13, F.len, 9, "#2a0f1a");
    ftx(g, F, 2, 15, "LIVE", "#ff4d6d");
    fr(g, F, F.len - 3, 16, 2, 2, "#ff4d6d");
  }, { bias: 0.04 });
  {
    const p = P(16.1, 15.2);
    light(p[0], p[1] - 17, 20, "#ff4d6d", () => Math.floor(env.time() * 1.3) % 7 !== 0);
  }
  I(10.3, 18.6, 0.9, 0.8, 8, (g) => {
    bx(g, 10.35, 18.65, 0.8, 0.7, 4, 0, "#f2c94c", { t: "#f7d96b" });
    bx(g, 10.45, 18.7, 0.6, 0.3, 3, 4, "#f2c94c");
  });
  I(16.3, 18.9, 0.4, 0.4, 26, (g) => {
    bx(g, 16.4, 19.0, 0.2, 0.2, 14, 0, "#3a3d46");
    bx(g, 16.3, 18.9, 0.4, 0.12, 10, 14, "#d8d8d8");
    const F = FL(16.3, 19.02, 0.4, 14);
    fr(g, F, 0, 0, F.len, 10, "#d8d8d8");
    fr(g, F, 1, 3, 2, 4, "#ff4d4d");
  });

  /* Parking : plots, flight cases, pneus */
  for (const [u, v] of [[3.0, 22.2], [4.0, 22.2], [5.0, 22.2]]) {
    I(u, v, 0.4, 0.4, 10, (g) => {
      const [X, Y] = pt(u + 0.2, v + 0.2);
      g.fillStyle = "#e8734a";
      for (let k = 0; k < 8; k++) g.fillRect(X - Math.floor(k / 2), Y - 8 + k, 1 + Math.floor(k / 2) * 2, 1);
      px(g, "#ffffff", X - 1, Y - 4, 3, 1);
      px(g, "#3a3d46", X - 4, Y, 9, 1);
    });
  }
  I(6.4, 21.75, 1.6, 0.7, 10, (g) => {
    bx(g, 6.45, 21.8, 0.7, 0.6, 7, 0, "#1d1d1f", { t: "#2a2d36" });
    bx(g, 7.25, 21.85, 0.65, 0.55, 5, 0, "#1d1d1f", { t: "#2a2d36" });
    bx(g, 6.55, 21.85, 0.5, 0.45, 3, 7, "#3a3d46");
  });
  I(16.2, 21.7, 0.6, 0.6, 12, (g) => {
    for (let k = 0; k < 3; k++) bx(g, 16.25, 21.75, 0.5, 0.5, 3, k * 3.5, "#2a2d36", { t: "#3a3d46" });
  });
}
