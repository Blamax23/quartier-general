import type { OfficeEvent } from "@/sim/source";
import { hhmm } from "./hooks";

/** Bulles en bas à gauche : les 3 derniers événements, pauses comprises. */
export function Feed({ events }: { events: readonly OfficeEvent[] }) {
  return (
    <div className="hq-feed" role="log" aria-label="Fil du bureau">
      {events.map((e) => (
        <div key={`${e.at.getTime()}-${e.text}`}>
          <b>{hhmm(e.at)}</b> {e.text}
        </div>
      ))}
    </div>
  );
}
