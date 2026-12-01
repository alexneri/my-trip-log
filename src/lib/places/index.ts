import type { Settings } from "../../types";
import { googleProvider } from "./google";
import { photonProvider } from "./photon";
import type { PlaceProvider } from "./types";

export type { Place, PlaceProvider } from "./types";

/**
 * Picks the search backend from settings. Google is used only when it is
 * both selected and has a key; otherwise search stays on OpenStreetMap.
 */
export function getPlaceProvider(s: Pick<Settings, "placeProvider" | "googleApiKey">): PlaceProvider {
  if (s.placeProvider === "google" && s.googleApiKey.trim()) {
    return googleProvider(s.googleApiKey.trim());
  }
  return photonProvider;
}
