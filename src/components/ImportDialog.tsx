import { useState } from "react";
import { Link } from "react-router-dom";
import { addExpense, addStop } from "../db";
import { formatDay } from "../lib/dates";
import type { LatLon } from "../lib/geo";
import { extractReservations, type ImportedItem } from "../lib/importReservation";
import { getPlaceProvider } from "../lib/places";
import { KIND_ICON, formatMoney, useSettings } from "../lib/ui";
import type { ExpenseCategory, Trip } from "../types";
import { Dialog } from "./Dialog";

const CATEGORY: Record<ImportedItem["kind"], ExpenseCategory> = {
  flight: "Flights",
  lodging: "Lodging",
  transport: "Transport",
  place: "Activities",
};

export function ImportDialog(p: { trip: Trip; days: string[]; near?: LatLon; onClose: () => void }) {
  const settings = useSettings();
  const [text, setText] = useState("");
  const [items, setItems] = useState<ImportedItem[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [logCosts, setLogCosts] = useState(true);
  const [busy, setBusy] = useState<"" | "extract" | "add">("");
  const [error, setError] = useState("");
  const hasKey = settings.anthropicApiKey.trim() !== "";

  const extract = async () => {
    setBusy("extract");
    setError("");
    try {
      const context = `Trip: "${p.trip.name}", ${p.trip.startDate} to ${p.trip.endDate}.`;
      const found = await extractReservations(text, settings, context);
      setItems(found);
      setPicked(new Set(found.map((_, i) => i)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy("");
    }
  };

  const addPicked = async () => {
    if (!items) return;
    setBusy("add");
    const provider = getPlaceProvider(settings);
    for (const [i, it] of items.entries()) {
      if (!picked.has(i)) continue;
      const inTrip = p.days.includes(it.date);
      // Best effort: a booking without a findable address still gets added.
      const hit = it.address
        ? await provider.search(it.address, { near: p.near }).then((r) => r[0]).catch(() => undefined)
        : undefined;
      const end = [it.endDate && it.endDate !== it.date ? it.endDate : "", it.endTime ?? ""].filter(Boolean).join(" ");
      const notes = [
        inTrip ? "" : `Date: ${it.date} (outside the trip dates)`,
        it.kind === "lodging" && end ? `Check-out: ${end}` : "",
        it.notes ?? "",
      ]
        .filter(Boolean)
        .join("\n");
      await addStop({
        tripId: p.trip.id,
        day: inTrip ? it.date : "",
        kind: it.kind,
        name: it.name,
        address: it.address ?? undefined,
        lat: hit?.lat,
        lon: hit?.lon,
        startTime: it.startTime ?? undefined,
        endTime: it.endDate && it.endDate !== it.date ? undefined : (it.endTime ?? undefined),
        confirmation: it.confirmation ?? undefined,
        notes: notes || undefined,
      });
      if (logCosts && it.cost != null && it.cost > 0) {
        const foreign = it.costCurrency && it.costCurrency !== p.trip.currency;
        await addExpense({
          tripId: p.trip.id,
          date: it.date,
          category: CATEGORY[it.kind],
          // Amounts are stored in the trip currency; flag ones that weren't converted.
          description: foreign ? `${it.name} (charged in ${it.costCurrency}, not converted)` : it.name,
          amount: it.cost,
        });
      }
    }
    p.onClose();
  };

  const toggle = (i: number) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  return (
    <Dialog title="Import a booking" onClose={p.onClose}>
      {!hasKey ? (
        <p>
          Import reads a pasted confirmation with Claude, so it needs an Anthropic API key. Add one in{" "}
          <Link to="/settings">Settings</Link>.
        </p>
      ) : items === null ? (
        <>
          <p className="hint">Paste a flight, hotel, train or restaurant confirmation. The text is sent to Anthropic to be read.</p>
          <textarea
            className="paste"
            rows={10}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste the confirmation email here"
            autoFocus
          />
          {error && <p className="error">{error}</p>}
          <div className="form-actions">
            <button className="btn primary" disabled={!text.trim() || busy !== ""} onClick={() => void extract()}>
              {busy ? "Reading…" : "Find bookings"}
            </button>
          </div>
        </>
      ) : items.length === 0 ? (
        <>
          <p>No bookings found in that text.</p>
          <div className="form-actions">
            <button className="btn" onClick={() => setItems(null)}>
              Try different text
            </button>
          </div>
        </>
      ) : (
        <>
          <ul className="import-list">
            {items.map((it, i) => (
              <li key={i}>
                <label>
                  <input type="checkbox" checked={picked.has(i)} onChange={() => toggle(i)} />
                  <span>
                    <strong>
                      {KIND_ICON[it.kind]} {it.name}
                    </strong>
                    <span>
                      {[
                        `${formatDay(it.date)}${it.startTime ? ` ${it.startTime}` : ""}`,
                        it.address,
                        it.confirmation && `Ref ${it.confirmation}`,
                        it.cost != null && formatMoney(it.cost, it.costCurrency ?? p.trip.currency),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    {!p.days.includes(it.date) && <span className="warn">Outside the trip dates, goes to Ideas</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {items.some((it) => it.cost != null) && (
            <label className="check">
              <input type="checkbox" checked={logCosts} onChange={(e) => setLogCosts(e.target.checked)} />
              Also log prices as expenses
            </label>
          )}
          <div className="form-actions">
            <button className="btn" onClick={() => setItems(null)} disabled={busy !== ""}>
              Back
            </button>
            <button className="btn primary" disabled={picked.size === 0 || busy !== ""} onClick={() => void addPicked()}>
              {busy === "add" ? "Adding…" : `Add ${picked.size} to trip`}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
