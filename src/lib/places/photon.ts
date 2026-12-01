import type { Place, PlaceProvider } from "./types";

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    osm_type?: string;
    osm_id?: number;
    name?: string;
    housenumber?: string;
    street?: string;
    district?: string;
    city?: string;
    state?: string;
    country?: string;
  };
}

export function photonToPlace(f: PhotonFeature): Place {
  const p = f.properties;
  const street = [p.housenumber, p.street].filter(Boolean).join(" ");
  const parts = [street, p.district, p.city, p.state, p.country].filter(Boolean) as string[];
  // Drop consecutive repeats ("Tokyo, Tokyo").
  const address = parts.filter((x, i) => x !== parts[i - 1]).join(", ");
  const [lon, lat] = f.geometry.coordinates;
  return {
    provider: "osm",
    id: `${p.osm_type ?? "X"}${p.osm_id ?? `${lat},${lon}`}`,
    name: p.name || street || address || "Unnamed place",
    address,
    lat,
    lon,
  };
}

/** OpenStreetMap search through Photon (photon.komoot.io). Free, no key. */
export const photonProvider: PlaceProvider = {
  id: "osm",
  label: "OpenStreetMap",
  async search(query, opts = {}) {
    const url = new URL("https://photon.komoot.io/api/");
    url.searchParams.set("q", query);
    url.searchParams.set("limit", "6");
    // Photon localises names for these languages only; otherwise it returns
    // the local-script name.
    const lang = (globalThis.navigator?.language ?? "en").slice(0, 2);
    if (["en", "de", "fr"].includes(lang)) url.searchParams.set("lang", lang);
    if (opts.near) {
      url.searchParams.set("lat", String(opts.near.lat));
      url.searchParams.set("lon", String(opts.near.lon));
    }
    const res = await fetch(url, { signal: opts.signal });
    if (!res.ok) throw new Error(`Place search failed (${res.status})`);
    const data = (await res.json()) as { features: PhotonFeature[] };
    return data.features.map(photonToPlace);
  },
};
