import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BudgetPanel } from "../components/BudgetPanel";
import { DaySection } from "../components/DaySection";
import { Dialog } from "../components/Dialog";
import { ImportDialog } from "../components/ImportDialog";
import { MapView, type MapLine, type MapStop } from "../components/MapView";
import { TripForm } from "../components/TripForm";
import { db, deleteTrip, liveStops, updateTrip } from "../db";
import { daysBetween, formatDay, formatRange } from "../lib/dates";
import type { LatLon } from "../lib/geo";
import { getRoute, type Leg, type Route } from "../lib/routing";
import { dayColor } from "../lib/ui";
import type { Stop } from "../types";

type Tab = "plan" | "map" | "budget";
const hasCoords = (s: Stop): s is Stop & LatLon => s.lat != null && s.lon != null;

export function TripView() {
  const { tripId = "" } = useParams();
  const nav = useNavigate();
  const trip = useLiveQuery(() => db.trips.get(tripId).then((t) => t ?? null), [tripId]);
  const stops = useLiveQuery(() => liveStops(tripId), [tripId]) ?? [];
  const [tab, setTab] = useState<Tab>("plan");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** undefined = show every day on the map. */
  const [focusDay, setFocusDay] = useState<string | undefined>();
  const [dialog, setDialog] = useState<"" | "edit" | "import">("");
  const [routes, setRoutes] = useState<Record<string, Route>>({});

  const days = useMemo(() => (trip ? daysBetween(trip.startDate, trip.endDate) : []), [trip]);

  // Group by day. Stops dated outside the trip (after the dates were edited)
  // fall back to Ideas instead of vanishing.
  const byDay = useMemo(() => {
    const m = new Map<string, Stop[]>(["", ...days].map((d) => [d, []]));
    for (const s of stops) (m.get(s.day) ?? m.get("")!).push(s);
    return m;
  }, [stops, days]);

  // One route per scheduled day with two or more located stops.
  const routeKey = days
    .map((d) => byDay.get(d)!.filter(hasCoords).map((s) => `${s.lat},${s.lon}`).join(";"))
    .join("|");
  useEffect(() => {
    let live = true;
    const jobs = days.map(async (d) => [d, await getRoute(byDay.get(d)!.filter(hasCoords))] as const);
    void Promise.all(jobs).then((r) => live && setRoutes(Object.fromEntries(r)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  const { labels, legs, mapStops, mapLines } = useMemo(() => {
    const labels = new Map<string, string>();
    const legs = new Map<string, Leg & { routed: boolean }>();
    const mapStops: MapStop[] = [];
    const mapLines: MapLine[] = [];
    ["", ...days].forEach((d) => {
      const color = dayColor(days.indexOf(d));
      const located = byDay.get(d)!.filter(hasCoords);
      const route = routes[d];
      const visible = focusDay === undefined || focusDay === d;
      located.forEach((s, i) => {
        const label = d ? String(i + 1) : "•";
        labels.set(s.id, label);
        // Skip legs from a route computed for a previous ordering.
        if (route && route.legs.length === located.length - 1 && route.legs[i]) {
          legs.set(s.id, { ...route.legs[i], routed: route.routed });
        }
        if (visible) mapStops.push({ id: s.id, lat: s.lat, lon: s.lon, label, color, title: s.name });
      });
      if (visible && route) mapLines.push({ id: d, color, line: route.line, dashed: !route.routed });
    });
    return { labels, legs, mapStops, mapLines };
  }, [byDay, days, routes, focusDay]);

  // Bias place search toward where the trip already is.
  const near = useMemo<LatLon | undefined>(() => {
    const located = stops.filter(hasCoords);
    if (!located.length) return undefined;
    return {
      lat: located.reduce((a, s) => a + s.lat, 0) / located.length,
      lon: located.reduce((a, s) => a + s.lon, 0) / located.length,
    };
  }, [stops]);

  if (trip === undefined) return null;
  if (trip === null || trip.deletedAt) {
    return (
      <div className="page">
        <div className="empty-state">
          <h2>Trip not found</h2>
          <Link className="btn" to="/">
            Back to trips
          </Link>
        </div>
      </div>
    );
  }

  const dayOptions = [
    ...days.map((d, i) => ({ value: d, label: `Day ${i + 1} · ${formatDay(d)}` })),
    { value: "", label: "Ideas" },
  ];

  const selectFromMap = (id: string) => {
    setSelectedId(id);
    setTab("plan");
    // Wait for the list to be visible again on phones before scrolling.
    requestAnimationFrame(() => document.getElementById(`stop-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
  };

  return (
    <div className={`trip tab-${tab}`}>
      <header className="trip-head">
        <Link to="/" className="icon-btn" aria-label="All trips">
          ←
        </Link>
        <button className="trip-title" onClick={() => setDialog("edit")} title="Edit trip">
          <strong>{trip.name}</strong>
          <span>{formatRange(trip.startDate, trip.endDate)}</span>
        </button>
        <button className="btn" onClick={() => setDialog("import")}>
          Import booking
        </button>
      </header>

      <nav className="tabs" aria-label="Trip sections">
        {(["plan", "map", "budget"] as const).map((t) => (
          <button key={t} className={`${tab === t ? "active" : ""} tab-btn-${t}`} onClick={() => setTab(t)}>
            {t === "plan" ? "Itinerary" : t === "map" ? "Map" : "Budget"}
          </button>
        ))}
      </nav>

      <main className="trip-body">
        <div className="panel">
          {tab === "budget" ? (
            <BudgetPanel trip={trip} />
          ) : (
            <div className="days">
              {["", ...days]
                // Ideas goes last, after the dated days.
                .sort((a, b) => (a === "" ? 1 : b === "" ? -1 : 0))
                .map((d) => (
                  <div key={d || "ideas"} id={`day-${d || "ideas"}`}>
                    <DaySection
                      tripId={trip.id}
                      day={d}
                      dayNumber={d ? days.indexOf(d) + 1 : null}
                      color={dayColor(days.indexOf(d))}
                      stops={byDay.get(d)!}
                      legs={legs}
                      labels={labels}
                      dayOptions={dayOptions}
                      near={near}
                      selectedId={selectedId}
                      onSelect={setSelectedId}
                      focused={focusDay === d}
                      onFocusDay={() => setFocusDay(focusDay === d ? undefined : d)}
                    />
                  </div>
                ))}
            </div>
          )}
        </div>
        <div className="map-panel">
          {focusDay !== undefined && (
            <button className="map-chip" onClick={() => setFocusDay(undefined)}>
              {focusDay ? `Day ${days.indexOf(focusDay) + 1} only` : "Ideas only"} · show all
            </button>
          )}
          <MapView stops={mapStops} lines={mapLines} selectedId={selectedId} onSelect={selectFromMap} />
        </div>
      </main>

      {dialog === "edit" && (
        <Dialog title="Edit trip" onClose={() => setDialog("")}>
          <TripForm
            initial={trip}
            submitLabel="Save"
            onSubmit={(f) => {
              void updateTrip(trip.id, f);
              setDialog("");
            }}
          />
          <button
            className="btn ghost danger"
            onClick={() => {
              if (confirm(`Delete "${trip.name}" and everything in it?`)) void deleteTrip(trip.id).then(() => nav("/"));
            }}
          >
            Delete trip
          </button>
        </Dialog>
      )}
      {dialog === "import" && <ImportDialog trip={trip} days={days} near={near} onClose={() => setDialog("")} />}
    </div>
  );
}
