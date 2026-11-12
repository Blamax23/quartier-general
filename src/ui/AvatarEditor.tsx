"use client";

import { useState } from "react";
import type { HairStyle, Look } from "@/data/agents";
import { lookSchema } from "@/data/lookSchema";
import { HAIR_STYLES } from "@/engine/avatar";
import { AvatarCanvas } from "./AvatarCanvas";

const HAIR_LABEL: Record<HairStyle, string> = {
  short: "Courte",
  long: "Longue",
  bun: "Chignon",
  pony: "Queue-de-cheval",
  curly: "Bouclée",
  bob: "Carré",
  bald: "Chauve",
  cap: "Casquette",
  beanie: "Bonnet",
};

type ColorKey = "hairColor" | "skin" | "shirt" | "pants";
const PALETTES: { key: ColorKey; label: string; colors: string[] }[] = [
  { key: "hairColor", label: "Cheveux", colors: ["#1c1c1c", "#2b1d14", "#3a2416", "#5a3a22", "#8a5a2b", "#a0522d", "#c0392b", "#d9b26a", "#e8d5a8", "#6b6b6b"] },
  { key: "skin", label: "Peau", colors: ["#f6d2b4", "#f1c7a3", "#e8b48f", "#dca37c", "#c98e66", "#8d5a3b"] },
  { key: "shirt", label: "Haut", colors: ["#1f2a44", "#c0392b", "#e8734a", "#f2c94c", "#62b37c", "#4a8fe8", "#8b6cf0", "#ef6f9a", "#ffffff", "#24222b"] },
  { key: "pants", label: "Bas", colors: ["#24222b", "#2f3552", "#3a5a8c", "#b49a74", "#5a4d6e", "#1d1d1f"] },
];

type Extras = Look["extras"];
const PHONES = "#4a8fe8";
/** Accessoires proposés : clé de `extras` et valeur quand il est porté. */
const ACCESSORIES: { key: keyof Extras; label: string; on: true | string }[] = [
  { key: "glasses", label: "Lunettes", on: true },
  { key: "beard", label: "Barbe", on: true },
  { key: "phones", label: "Casque audio", on: PHONES },
  { key: "tie", label: "Cravate", on: true },
  { key: "jacket", label: "Veste de rallye", on: true },
  { key: "hoodie", label: "Sweat", on: true },
];

function withExtra(look: Look, key: keyof Extras, value: true | string | undefined): Look {
  const extras: Extras = { ...look.extras };
  if (value === undefined) delete extras[key];
  else (extras as Record<string, true | string>)[key] = value;
  return { ...look, extras };
}

export interface AvatarEditorProps {
  look: Look;
  /** Renvoie null si l'enregistrement a réussi, sinon le message d'erreur. */
  onSave(look: Look): Promise<string | null>;
  onClose(): void;
}

/** Mon avatar : coiffure, couleurs et accessoires, avec aperçu en direct. */
export function AvatarEditor({ look: initial, onSave, onClose }: AvatarEditorProps) {
  const [look, setLook] = useState<Look>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const parsed = lookSchema.safeParse(look);
    if (!parsed.success) {
      setError("Apparence invalide.");
      return;
    }
    setBusy(true);
    setError(null);
    const err = await onSave(parsed.data);
    setBusy(false);
    if (err) setError(err);
    else onClose();
  }

  return (
    <div className="hq-panel hq-editor" role="dialog" aria-label="Mon avatar">
      <button type="button" className="x" aria-label="Fermer" onClick={onClose}>
        ×
      </button>
      <div className="hd">
        <AvatarCanvas look={look} scale={4} className="preview" />
        <div>
          <h2 className="nm">Mon avatar</h2>
          <p className="hint">Le changement apparaît aussitôt dans l’open space, pour les deux comptes.</p>
        </div>
      </div>

      <h4 id="ed-hair">Coiffure</h4>
      <div className="opts" role="group" aria-labelledby="ed-hair">
        {HAIR_STYLES.map((h) => (
          <button key={h} type="button" className="opt" aria-pressed={look.hair === h} onClick={() => setLook({ ...look, hair: h })}>
            {HAIR_LABEL[h]}
          </button>
        ))}
      </div>

      {PALETTES.map(({ key, label, colors }) => {
        const list = colors.includes(look[key]) ? colors : [look[key], ...colors];
        return (
          <div key={key}>
            <h4 id={`ed-${key}`}>{label}</h4>
            <div className="swatches" role="group" aria-labelledby={`ed-${key}`}>
              {list.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="sw"
                  style={{ background: c }}
                  aria-label={`${label} ${c}`}
                  aria-pressed={look[key] === c}
                  onClick={() => setLook({ ...look, [key]: c })}
                />
              ))}
            </div>
          </div>
        );
      })}

      <h4 id="ed-acc">Accessoires</h4>
      <div className="opts" role="group" aria-labelledby="ed-acc">
        {ACCESSORIES.map(({ key, label, on }) => {
          const worn = look.extras[key] !== undefined;
          return (
            <button key={key} type="button" className="opt" aria-pressed={worn} onClick={() => setLook(withExtra(look, key, worn ? undefined : on))}>
              {label}
            </button>
          );
        })}
      </div>

      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="button" className="cbtn" disabled={busy} onClick={save}>
          {busy ? "Enregistrement…" : "Enregistrer"}
        </button>
        <button type="button" className="cbtn ghost" onClick={onClose}>
          Annuler
        </button>
      </div>
    </div>
  );
}
