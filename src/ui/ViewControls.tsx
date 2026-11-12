import type { ModeChoice } from "@/engine/renderer";

const MODES: { mode: ModeChoice; label: string }[] = [
  { mode: "auto", label: "Auto (heure réelle)" },
  { mode: "matin", label: "Matin" },
  { mode: "jour", label: "Journée" },
  { mode: "soir", label: "Soir" },
  { mode: "nuit", label: "Nuit" },
];

export interface ViewControlsProps {
  mode: ModeChoice;
  onMode(m: ModeChoice): void;
  fullscreen: boolean;
  onFullscreen(): void;
}

/** Sélecteur d'ambiance et bouton plein écran. */
export function ViewControls({ mode, onMode, fullscreen, onFullscreen }: ViewControlsProps) {
  return (
    <div className="hq-card hq-view" role="group" aria-label="Affichage">
      <span className="lbl">Ambiance</span>
      {MODES.map((m) => (
        <button key={m.mode} type="button" aria-pressed={mode === m.mode} onClick={() => onMode(m.mode)}>
          {m.label}
        </button>
      ))}
      <button type="button" className="fs" onClick={onFullscreen}>
        {fullscreen ? "Quitter le plein écran" : "⛶ Plein écran"}
      </button>
    </div>
  );
}
