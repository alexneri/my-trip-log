import { haversine, type LatLon } from "./geo";

export interface Leg {
  /** Metres. */
  distance: number;
  /** Seconds. */
  duration: number;
}

export interface Route {
  /** [lon, lat] pairs for drawing. */
  line: [number, number][];
  /** One per consecutive pair of points. */
  legs: Leg[];
  /** False when the router was unreachable and legs are straight-line guesses. */
  routed: boolean;
}

const cache = new Map<string, Promise<Route>>();

/** Straight lines at ~30 km/h. Used offline or when the router fails. */
export function straightLineRoute(points: LatLon[]): Route {
  const legs = points.slice(1).map((p, i) => {
    const distance = haversine(points[i], p);
    return { distance, duration: distance / (30000 / 3600) };
  });
  return { line: points.map((p) => [p.lon, p.lat]), legs, routed: false };
}

async function fetchRoute(points: LatLon[]): Promise<Route> {
  const coords = points.map((p) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`).join(";");
  // Public OSRM demo server: driving profile only, fine for personal use.
  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Routing failed (${res.status})`);
  const data = await res.json();
  const r = data.routes?.[0];
  if (!r) throw new Error("No route found");
  return {
    line: r.geometry.coordinates,
    legs: r.legs.map((l: Leg) => ({ distance: l.distance, duration: l.duration })),
    routed: true,
  };
}

/** Driving route through the points in order. Never rejects. */
export function getRoute(points: LatLon[]): Promise<Route> {
  if (points.length < 2) return Promise.resolve({ line: [], legs: [], routed: true });
  const key = points.map((p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).join("|");
  let hit = cache.get(key);
  if (!hit) {
    hit = fetchRoute(points).catch(() => {
      cache.delete(key); // retry next time rather than caching the fallback
      return straightLineRoute(points);
    });
    cache.set(key, hit);
  }
  return hit;
}
