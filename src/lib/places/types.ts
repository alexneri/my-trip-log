import type { LatLon } from "../geo";

export interface Place {
  provider: string;
  id: string;
  name: string;
  address: string;
  lat: number;
  lon: number;
}

export interface SearchOptions {
  /** Prefer results near this point (the trip's existing stops). */
  near?: LatLon;
  signal?: AbortSignal;
}

export interface PlaceProvider {
  id: string;
  label: string;
  search(query: string, opts?: SearchOptions): Promise<Place[]>;
}
