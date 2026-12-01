import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Dialog } from "../components/Dialog";
import { TripForm } from "../components/TripForm";
import { createTrip, db } from "../db";
import { formatRange, today } from "../lib/dates";

export function TripList() {
  const nav = useNavigate();
  const [creating, setCreating] = useState(false);
  const trips = useLiveQuery(async () => {
    const all = (await db.trips.toArray()).filter((t) => !t.deletedAt);
    const stops = (await db.stops.toArray()).filter((s) => !s.deletedAt);
    return all
      .map((t) => ({ ...t, stopCount: stops.filter((s) => s.tripId === t.id).length }))
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, []);

  const t = today();
  const upcoming = trips?.filter((x) => x.endDate >= t).reverse() ?? [];
  const past = trips?.filter((x) => x.endDate < t) ?? [];

  const card = (trip: NonNullable<typeof trips>[number]) => (
    <li key={trip.id}>
      <Link to={`/trip/${trip.id}`} className="trip-card">
        <strong>{trip.name}</strong>
        <span>{formatRange(trip.startDate, trip.endDate)}</span>
        <span className="muted">
          {trip.stopCount} {trip.stopCount === 1 ? "stop" : "stops"}
        </span>
      </Link>
    </li>
  );

  return (
    <div className="page">
      <header className="page-head">
        <h1>My Trip Log</h1>
        <div className="row">
          <Link className="btn ghost" to="/settings">
            Settings
          </Link>
          <button className="btn primary" onClick={() => setCreating(true)}>
            New trip
          </button>
        </div>
      </header>

      {trips && trips.length === 0 && (
        <div className="empty-state">
          <h2>No trips yet</h2>
          <p>Create one to start adding days, places and a budget.</p>
          <button className="btn primary" onClick={() => setCreating(true)}>
            Plan a trip
          </button>
        </div>
      )}

      {upcoming.length > 0 && <ul className="trip-grid">{upcoming.map(card)}</ul>}
      {past.length > 0 && (
        <>
          <h2 className="section-title">Past</h2>
          <ul className="trip-grid past">{past.map(card)}</ul>
        </>
      )}

      {creating && (
        <Dialog title="New trip" onClose={() => setCreating(false)}>
          <TripForm submitLabel="Create trip" onSubmit={(f) => void createTrip(f).then((id) => nav(`/trip/${id}`))} />
        </Dialog>
      )}
    </div>
  );
}
