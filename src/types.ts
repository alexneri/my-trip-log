/** ISO calendar date, "YYYY-MM-DD". */
export type DateStr = string;

/**
 * Every record carries `updatedAt` and an optional `deletedAt` tombstone.
 * Merging two devices is then "newest updatedAt wins per id", which is what
 * backup import does today and what a sync backend will do later.
 */
export interface Syncable {
  id: string;
  updatedAt: number;
  deletedAt?: number;
}

export interface Trip extends Syncable {
  name: string;
  startDate: DateStr;
  endDate: DateStr;
  currency: string;
  /** Planned total spend, in `currency`. */
  budget?: number;
  notes?: string;
  createdAt: number;
}

export type StopKind = "place" | "flight" | "lodging" | "transport" | "note";

export interface Stop extends Syncable {
  tripId: string;
  /** Day this stop belongs to; "" means the unscheduled "Ideas" bucket. */
  day: DateStr | "";
  /** Position within the day, ascending. */
  order: number;
  kind: StopKind;
  name: string;
  address?: string;
  lat?: number;
  lon?: number;
  /** "HH:MM", 24h. */
  startTime?: string;
  endTime?: string;
  notes?: string;
  confirmation?: string;
  /** Where the place came from, so it can be re-fetched or opened later. */
  source?: { provider: string; id: string };
}

export const EXPENSE_CATEGORIES = [
  "Lodging",
  "Flights",
  "Transport",
  "Food",
  "Activities",
  "Shopping",
  "Other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Expense extends Syncable {
  tripId: string;
  date: DateStr;
  category: ExpenseCategory;
  description: string;
  /** In the trip's currency. */
  amount: number;
}

export type PlaceProviderId = "osm" | "google";

export interface Settings {
  placeProvider: PlaceProviderId;
  googleApiKey: string;
  anthropicApiKey: string;
  importModel: string;
}

export const DEFAULT_SETTINGS: Settings = {
  placeProvider: "osm",
  googleApiKey: "",
  anthropicApiKey: "",
  importModel: "claude-opus-5-5",
};
