import type { Table } from "dexie";
import { db } from "../db";
import type { Expense, Stop, Syncable, Trip } from "../types";

export interface Backup {
  app: "my-trip-log";
  version: 1;
  exportedAt: number;
  trips: Trip[];
  stops: Stop[];
  expenses: Expense[];
}

/** Everything except settings. Tombstones are included so deletes propagate. */
export async function exportBackup(): Promise<Backup> {
  const [trips, stops, expenses] = await Promise.all([
    db.trips.toArray(),
    db.stops.toArray(),
    db.expenses.toArray(),
  ]);
  return { app: "my-trip-log", version: 1, exportedAt: Date.now(), trips, stops, expenses };
}

/**
 * Last-write-wins merge of one table: an incoming record replaces the local
 * one only when it is strictly newer. Returns how many records were written.
 */
async function mergeTable<T extends Syncable>(table: Table<T, string>, incoming: T[]): Promise<number> {
  const local = await table.bulkGet(incoming.map((r) => r.id));
  const winners = incoming.filter((r, i) => {
    const mine = local[i];
    return !mine || r.updatedAt > mine.updatedAt;
  });
  await table.bulkPut(winners);
  return winners.length;
}

export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  const b = data as Partial<Backup>;
  if (b?.app !== "my-trip-log" || !Array.isArray(b.trips) || !Array.isArray(b.stops) || !Array.isArray(b.expenses)) {
    throw new Error("That file isn't a My Trip Log backup.");
  }
  if (b.version !== 1) throw new Error(`Unsupported backup version: ${b.version}`);
  const ok = (r: Syncable) => typeof r?.id === "string" && typeof r?.updatedAt === "number";
  if (![...b.trips, ...b.stops, ...b.expenses].every(ok)) {
    throw new Error("The backup contains records without an id or timestamp.");
  }
  return b as Backup;
}

export async function importBackup(backup: Backup): Promise<{ written: number; total: number }> {
  return db.transaction("rw", db.trips, db.stops, db.expenses, async () => {
    const counts = await Promise.all([
      mergeTable(db.trips, backup.trips),
      mergeTable(db.stops, backup.stops),
      mergeTable(db.expenses, backup.expenses),
    ]);
    return {
      written: counts.reduce((a, b) => a + b, 0),
      total: backup.trips.length + backup.stops.length + backup.expenses.length,
    };
  });
}
