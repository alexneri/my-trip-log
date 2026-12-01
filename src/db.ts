import Dexie, { type Table } from "dexie";
import { DEFAULT_SETTINGS, type Expense, type Settings, type Stop, type Trip } from "./types";

class TripDB extends Dexie {
  trips!: Table<Trip, string>;
  stops!: Table<Stop, string>;
  expenses!: Table<Expense, string>;
  settings!: Table<{ key: string; value: unknown }, string>;

  constructor() {
    super("my-trip-log");
    this.version(1).stores({
      trips: "id, updatedAt",
      stops: "id, tripId, [tripId+day], updatedAt",
      expenses: "id, tripId, updatedAt",
      settings: "key",
    });
  }
}

export const db = new TripDB();

export const newId = () => crypto.randomUUID();
const now = () => Date.now();

// ---- Trips ----

export async function createTrip(
  input: Pick<Trip, "name" | "startDate" | "endDate" | "currency">,
): Promise<string> {
  const id = newId();
  await db.trips.add({ ...input, id, createdAt: now(), updatedAt: now() });
  return id;
}

export function updateTrip(id: string, patch: Partial<Trip>) {
  return db.trips.update(id, { ...patch, updatedAt: now() });
}

/** Tombstones the trip and everything in it, so the delete survives a merge. */
export function deleteTrip(id: string) {
  return db.transaction("rw", db.trips, db.stops, db.expenses, async () => {
    const t = now();
    await db.trips.update(id, { deletedAt: t, updatedAt: t });
    await db.stops.where("tripId").equals(id).modify({ deletedAt: t, updatedAt: t });
    await db.expenses.where("tripId").equals(id).modify({ deletedAt: t, updatedAt: t });
  });
}

// ---- Stops ----

export async function liveStops(tripId: string): Promise<Stop[]> {
  const all = await db.stops.where("tripId").equals(tripId).toArray();
  return all.filter((s) => !s.deletedAt).sort((a, b) => a.order - b.order);
}

async function nextOrder(tripId: string, day: string): Promise<number> {
  const inDay = (await liveStops(tripId)).filter((s) => s.day === day);
  return inDay.length ? Math.max(...inDay.map((s) => s.order)) + 1 : 0;
}

export async function addStop(
  input: Omit<Stop, "id" | "order" | "updatedAt" | "deletedAt">,
): Promise<string> {
  const id = newId();
  const order = await nextOrder(input.tripId, input.day);
  await db.stops.add({ ...input, id, order, updatedAt: now() });
  return id;
}

export function updateStop(id: string, patch: Partial<Stop>) {
  return db.stops.update(id, { ...patch, updatedAt: now() });
}

export function deleteStop(id: string) {
  return db.stops.update(id, { deletedAt: now(), updatedAt: now() });
}

export async function moveStopToDay(id: string, day: string) {
  const stop = await db.stops.get(id);
  if (!stop || stop.day === day) return;
  const order = await nextOrder(stop.tripId, day);
  await db.stops.update(id, { day, order, updatedAt: now() });
}

/** Rewrites `order` for one day to match the given id sequence. */
export function reorderStops(orderedIds: string[]) {
  return db.transaction("rw", db.stops, async () => {
    const t = now();
    await Promise.all(orderedIds.map((id, i) => db.stops.update(id, { order: i, updatedAt: t })));
  });
}

// ---- Expenses ----

export async function liveExpenses(tripId: string): Promise<Expense[]> {
  const all = await db.expenses.where("tripId").equals(tripId).toArray();
  return all
    .filter((e) => !e.deletedAt)
    .sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);
}

export async function addExpense(input: Omit<Expense, "id" | "updatedAt" | "deletedAt">) {
  const id = newId();
  await db.expenses.add({ ...input, id, updatedAt: now() });
  return id;
}

export function deleteExpense(id: string) {
  return db.expenses.update(id, { deletedAt: now(), updatedAt: now() });
}

// ---- Settings (device-local, never exported: they hold API keys) ----

export async function getSettings(): Promise<Settings> {
  const rows = await db.settings.toArray();
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { ...DEFAULT_SETTINGS, ...stored } as Settings;
}

export function saveSettings(patch: Partial<Settings>) {
  return db.settings.bulkPut(Object.entries(patch).map(([key, value]) => ({ key, value })));
}
