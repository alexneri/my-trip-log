import type { Place, PlaceProvider } from "./types";

interface GooglePlace {
  id: string;
  displayName?: { text: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
}

/**
 * Google Places API (New), Text Search. Called straight from the browser, so
 * the key should be restricted to this app's origin (HTTP referrer) and to
 * the Places API in the Google Cloud console.
 */
export function googleProvider(apiKey: string): PlaceProvider {
  return {
    id: "google",
    label: "Google Places",
    async search(query, opts = {}) {
      const body: Record<string, unknown> = { textQuery: query, pageSize: 6 };
      if (opts.near) {
        body.locationBias = {
          circle: {
            center: { latitude: opts.near.lat, longitude: opts.near.lon },
            radius: 50000,
          },
        };
      }
      const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        signal: opts.signal,
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location",
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const detail = await res.json().catch(() => null);
        throw new Error(detail?.error?.message ?? `Google Places search failed (${res.status})`);
      }
      const data = (await res.json()) as { places?: GooglePlace[] };
      return (data.places ?? [])
        .filter((p) => p.location)
        .map(
          (p): Place => ({
            provider: "google",
            id: p.id,
            name: p.displayName?.text ?? p.formattedAddress ?? "Unnamed place",
            address: p.formattedAddress ?? "",
            lat: p.location!.latitude,
            lon: p.location!.longitude,
          }),
        );
    },
  };
}
