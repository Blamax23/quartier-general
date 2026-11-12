import type { LoggedEvent } from "@/office/store";
import { hhmm } from "./hooks";

/** Bulles en bas à gauche : les 3 derniers événements, pauses comprises. */
export function Feed({ events }: { events: readonly LoggedEvent[] }) {
  return (
    <div className="hq-feed" role="log" aria-label="Fil du bureau">
      {events.map((e) => (
        <div key={e.id}>
          <b>{hhmm(e.at)}</b> {e.text}
        </div>
      ))}
    </div>
  );
}
