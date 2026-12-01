import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { addStop, createTrip, db, deleteTrip, liveStops, moveStopToDay, reorderStops } from "../db";
import { exportBackup, importBackup, parseBackup } from "./backup";
import { daysBetween } from "./dates";
import { formatDuration, haversine } from "./geo";
import { getPlaceProvider } from "./places";
import { photonToPlace } from "./places/photon";
import { straightLineRoute } from "./routing";

beforeEach(async () => {
  await Promise.all([db.trips.clear(), db.stops.clear(), db.expenses.clear(), db.settings.clear()]);
});

const trip = () => createTrip({ name: "Kyoto", startDate: "2027-03-01", endDate: "2027-03-03", currency: "JPY" });

describe("dates", () => {
  it("lists days inclusively, across a month boundary", () => {
    expect(daysBetween("2027-02-27", "2027-03-01")).toEqual(["2027-02-27", "2027-02-28", "2027-03-01"]);
  });
  it("returns nothing for a reversed range", () => {
    expect(daysBetween("2027-03-02", "2027-03-01")).toEqual([]);
  });
});

describe("geo", () => {
  it("measures Tokyo Tower to Skytree at about 8.2 km", () => {
    const d = haversine({ lat: 35.6586, lon: 139.7454 }, { lat: 35.7101, lon: 139.8107 });
    expect(d).toBeGreaterThan(8000);
    expect(d).toBeLessThan(8500);
  });
  it("formats durations", () => {
    expect(formatDuration(20)).toBe("1 min");
    expect(formatDuration(3600)).toBe("1 h");
    expect(formatDuration(5400)).toBe("1 h 30 min");
  });
  it("falls back to one straight leg per pair", () => {
    const r = straightLineRoute([{ lat: 0, lon: 0 }, { lat: 0, lon: 1 }, { lat: 1, lon: 1 }]);
    expect(r.routed).toBe(false);
    expect(r.legs).toHaveLength(2);
    expect(r.line).toEqual([[0, 0], [1, 0], [1, 1]]);
  });
});

describe("stops", () => {
  it("appends, reorders and moves between days", async () => {
    const tripId = await trip();
    const mk = (name: string, day: string) => addStop({ tripId, day, kind: "place", name });
    const a = await mk("A", "2027-03-01");
    const b = await mk("B", "2027-03-01");
    const c = await mk("C", "2027-03-02");

    await reorderStops([b, a]);
    const names = async (day: string) => (await liveStops(tripId)).filter((s) => s.day === day).map((s) => s.name);
    expect(await names("2027-03-01")).toEqual(["B", "A"]);

    await moveStopToDay(b, "2027-03-02");
    expect(await names("2027-03-01")).toEqual(["A"]);
    expect(await names("2027-03-02")).toEqual(["C", "B"]);
    expect(c).toBeTruthy();
  });

  it("deleting a trip tombstones its stops", async () => {
    const tripId = await trip();
    await addStop({ tripId, day: "", kind: "note", name: "X" });
    await deleteTrip(tripId);
    expect(await liveStops(tripId)).toEqual([]);
    expect((await db.stops.toArray())[0].deletedAt).toBeTypeOf("number");
  });
});

describe("backup merge", () => {
  it("round-trips through export and import", async () => {
    const tripId = await trip();
    await addStop({ tripId, day: "2027-03-01", kind: "place", name: "Fushimi Inari", lat: 34.967, lon: 135.772 });
    const file = JSON.stringify(await exportBackup());
    await Promise.all([db.trips.clear(), db.stops.clear()]);

    const r = await importBackup(parseBackup(file));
    expect(r).toEqual({ written: 2, total: 2 });
    expect((await liveStops(tripId))[0].name).toBe("Fushimi Inari");
  });

  it("keeps the newer edit on each side and carries deletes across", async () => {
    const tripId = await trip();
    const keep = await addStop({ tripId, day: "", kind: "note", name: "local-new" });
    const lose = await addStop({ tripId, day: "", kind: "note", name: "local-old" });
    const gone = await addStop({ tripId, day: "", kind: "note", name: "deleted-elsewhere" });
    const backup = await exportBackup();
    const at = (id: string) => backup.stops.find((s) => s.id === id)!;

    // The other device: an older copy of one, a newer copy of another, a delete.
    Object.assign(at(keep), { name: "remote-stale", updatedAt: at(keep).updatedAt - 1000 });
    Object.assign(at(lose), { name: "remote-new", updatedAt: at(lose).updatedAt + 1000 });
    Object.assign(at(gone), { deletedAt: Date.now() + 1000, updatedAt: Date.now() + 1000 });

    await importBackup(backup);
    const names = (await liveStops(tripId)).map((s) => s.name).sort();
    expect(names).toEqual(["local-new", "remote-new"]);
  });

  it("rejects files that aren't backups", () => {
    expect(() => parseBackup("nope")).toThrow(/valid JSON/);
    expect(() => parseBackup('{"app":"other"}')).toThrow(/My Trip Log backup/);
    expect(() =>
      parseBackup(JSON.stringify({ app: "my-trip-log", version: 1, trips: [{ name: "no id" }], stops: [], expenses: [] })),
    ).toThrow(/id or timestamp/);
  });
});

describe("place providers", () => {
  it("uses Google only when selected and keyed", () => {
    expect(getPlaceProvider({ placeProvider: "osm", googleApiKey: "k" }).id).toBe("osm");
    expect(getPlaceProvider({ placeProvider: "google", googleApiKey: "  " }).id).toBe("osm");
    expect(getPlaceProvider({ placeProvider: "google", googleApiKey: "k" }).id).toBe("google");
  });

  it("maps a Photon feature, collapsing repeated address parts", () => {
    const p = photonToPlace({
      geometry: { coordinates: [139.7454, 35.6586] },
      properties: { osm_type: "W", osm_id: 1, name: "Tokyo Tower", street: "Shibakoen", housenumber: "4", city: "Tokyo", state: "Tokyo", country: "Japan" },
    });
    expect(p).toMatchObject({ provider: "osm", id: "W1", name: "Tokyo Tower", lat: 35.6586, lon: 139.7454 });
    expect(p.address).toBe("4 Shibakoen, Tokyo, Japan");
  });
});
