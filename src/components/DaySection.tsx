import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { addStop, deleteStop, moveStopToDay, reorderStops, updateStop } from "../db";
import { formatDay } from "../lib/dates";
import { formatDistance, formatDuration, type LatLon } from "../lib/geo";
import type { Leg } from "../lib/routing";
import { KIND_ICON, KIND_LABEL } from "../lib/ui";
import type { Stop, StopKind } from "../types";
import { PlaceSearch } from "./PlaceSearch";

interface Props {
  tripId: string;
  /** "" for the Ideas bucket. */
  day: string;
  dayNumber: number | null;
  color: string;
  stops: Stop[];
  /** Leg leaving each stop, keyed by stop id. */
  legs: Map<string, Leg & { routed: boolean }>;
  /** Pin label per stop id, for stops that are on the map. */
  labels: Map<string, string>;
  dayOptions: { value: string; label: string }[];
  near?: LatLon;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  focused: boolean;
  onFocusDay: () => void;
}

export function DaySection(p: Props) {
  // A small drag distance keeps taps and scrolling working on touch screens.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = p.stops.map((s) => s.id);
    const next = arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id)));
    void reorderStops(next);
  };

  const add = (fields: Partial<Stop> & { name: string; kind: StopKind }) =>
    addStop({ tripId: p.tripId, day: p.day, ...fields }).then(p.onSelect);

  return (
    <section className="day" style={{ "--day": p.color } as React.CSSProperties}>
      <header className="day-head">
        <button className={`day-title ${p.focused ? "focused" : ""}`} onClick={p.onFocusDay} title="Show only this day on the map">
          <span className="day-dot" />
          {p.day ? (
            <>
              <strong>Day {p.dayNumber}</strong>
              <span>{formatDay(p.day)}</span>
            </>
          ) : (
            <>
              <strong>Ideas</strong>
              <span>Not scheduled yet</span>
            </>
          )}
        </button>
        <span className="day-count">{p.stops.length || ""}</span>
      </header>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={p.stops.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <ol className="stops">
            {p.stops.map((s) => (
              <StopCard
                key={s.id}
                stop={s}
                label={p.labels.get(s.id)}
                leg={p.legs.get(s.id)}
                dayOptions={p.dayOptions}
                open={p.selectedId === s.id}
                onToggle={() => p.onSelect(p.selectedId === s.id ? null : s.id)}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>

      <div className="day-add">
        <PlaceSearch
          near={p.near}
          placeholder={p.day ? "Add a place" : "Add an idea"}
          onPick={(pl) =>
            add({
              kind: "place",
              name: pl.name,
              address: pl.address,
              lat: pl.lat,
              lon: pl.lon,
              source: { provider: pl.provider, id: pl.id },
            })
          }
          onPickText={(name) => add({ kind: "note", name })}
        />
      </div>
    </section>
  );
}

function StopCard(p: {
  stop: Stop;
  label?: string;
  leg?: Leg & { routed: boolean };
  dayOptions: { value: string; label: string }[];
  open: boolean;
  onToggle: () => void;
}) {
  const { stop: s } = p;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: s.id });
  const times = [s.startTime, s.endTime].filter(Boolean).join("–");
  const sub = [times, s.address].filter(Boolean).join(" · ");
  const set = (patch: Partial<Stop>) => void updateStop(s.id, patch);

  return (
    <li
      ref={setNodeRef}
      id={`stop-${s.id}`}
      className={`stop ${p.open ? "open" : ""} ${isDragging ? "dragging" : ""}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <div className="stop-row">
        <button className="handle" aria-label={`Reorder ${s.name}`} {...attributes} {...listeners}>
          ⋮⋮
        </button>
        <button className="stop-main" onClick={p.onToggle} aria-expanded={p.open}>
          <span className={`badge ${p.label ? "" : "plain"}`}>{p.label ?? KIND_ICON[s.kind]}</span>
          <span className="stop-text">
            <strong>{s.name}</strong>
            {sub && <span>{sub}</span>}
            {!p.open && s.notes && <span className="stop-notes">{s.notes}</span>}
          </span>
        </button>
      </div>

      {p.open && (
        <div className="stop-edit">
          <label className="full">
            Name
            <input value={s.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label>
            Type
            <select value={s.kind} onChange={(e) => set({ kind: e.target.value as StopKind })}>
              {Object.entries(KIND_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Day
            <select value={s.day} onChange={(e) => void moveStopToDay(s.id, e.target.value)}>
              {p.dayOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Starts
            <input type="time" value={s.startTime ?? ""} onChange={(e) => set({ startTime: e.target.value || undefined })} />
          </label>
          <label>
            Ends
            <input type="time" value={s.endTime ?? ""} onChange={(e) => set({ endTime: e.target.value || undefined })} />
          </label>
          <label className="full">
            Confirmation
            <input value={s.confirmation ?? ""} onChange={(e) => set({ confirmation: e.target.value || undefined })} />
          </label>
          <label className="full">
            Notes
            <textarea rows={3} value={s.notes ?? ""} onChange={(e) => set({ notes: e.target.value || undefined })} />
          </label>
          <div className="stop-actions full">
            {s.lat != null && s.lon != null && (
              <a
                className="btn ghost"
                target="_blank"
                rel="noreferrer"
                href={`https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lon}`}
              >
                Open in Maps
              </a>
            )}
            <button className="btn ghost danger" onClick={() => void deleteStop(s.id)}>
              Remove
            </button>
          </div>
        </div>
      )}

      {p.leg && (
        <div className="leg" title={p.leg.routed ? "Driving time" : "Straight-line estimate (router unavailable)"}>
          {p.leg.routed ? "🚗" : "≈"} {formatDuration(p.leg.duration)} · {formatDistance(p.leg.distance)}
        </div>
      )}
    </li>
  );
}
