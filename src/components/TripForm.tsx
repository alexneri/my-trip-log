import { useState } from "react";
import { addDays, today } from "../lib/dates";
import type { Trip } from "../types";

export type TripFields = Pick<Trip, "name" | "startDate" | "endDate" | "currency">;

const CURRENCIES = ["USD", "EUR", "JPY", "GBP", "AUD", "CAD", "CHF", "CNY", "HKD", "KRW", "PHP", "SGD", "THB", "TWD"];

export function TripForm(p: { initial?: TripFields; submitLabel: string; onSubmit: (t: TripFields) => void }) {
  const [name, setName] = useState(p.initial?.name ?? "");
  const [startDate, setStart] = useState(p.initial?.startDate ?? today());
  const [endDate, setEnd] = useState(p.initial?.endDate ?? addDays(today(), 6));
  const [currency, setCurrency] = useState(p.initial?.currency ?? "USD");
  const options = CURRENCIES.includes(currency) ? CURRENCIES : [currency, ...CURRENCIES];

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        p.onSubmit({ name: name.trim(), startDate, endDate: endDate < startDate ? startDate : endDate, currency });
      }}
    >
      <label className="full">
        Trip name
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Kyoto in spring" required autoFocus />
      </label>
      <label>
        From
        <input type="date" value={startDate} onChange={(e) => setStart(e.target.value)} required />
      </label>
      <label>
        To
        <input type="date" value={endDate} min={startDate} onChange={(e) => setEnd(e.target.value)} required />
      </label>
      <label>
        Currency
        <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
          {options.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <div className="form-actions full">
        <button className="btn primary">{p.submitLabel}</button>
      </div>
    </form>
  );
}
