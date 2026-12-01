import { useLiveQuery } from "dexie-react-hooks";
import { getSettings } from "../db";
import { DEFAULT_SETTINGS, type Settings, type StopKind } from "../types";

export function useSettings(): Settings {
  return useLiveQuery(getSettings, []) ?? DEFAULT_SETTINGS;
}

const DAY_COLORS = ["#0f766e", "#c2410c", "#6d28d9", "#be185d", "#1d4ed8", "#a16207", "#15803d", "#b91c1c"];
export const IDEAS_COLOR = "#6b7280";

export function dayColor(index: number): string {
  return index < 0 ? IDEAS_COLOR : DAY_COLORS[index % DAY_COLORS.length];
}

export const KIND_LABEL: Record<StopKind, string> = {
  place: "Place",
  flight: "Flight",
  lodging: "Lodging",
  transport: "Transport",
  note: "Note",
};

export const KIND_ICON: Record<StopKind, string> = {
  place: "📍",
  flight: "✈️",
  lodging: "🛏️",
  transport: "🚆",
  note: "📝",
};

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}
