import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { addExpense, deleteExpense, liveExpenses, updateTrip } from "../db";
import { formatDay, today } from "../lib/dates";
import { formatMoney } from "../lib/ui";
import { EXPENSE_CATEGORIES, type ExpenseCategory, type Trip } from "../types";

export function BudgetPanel({ trip }: { trip: Trip }) {
  const expenses = useLiveQuery(() => liveExpenses(trip.id), [trip.id]) ?? [];
  const t = today();
  const defaultDate = t >= trip.startDate && t <= trip.endDate ? t : trip.startDate;
  const [date, setDate] = useState(defaultDate);
  const [category, setCategory] = useState<ExpenseCategory>("Food");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");

  const total = expenses.reduce((a, e) => a + e.amount, 0);
  const byCat = EXPENSE_CATEGORIES.map((c) => ({
    category: c,
    sum: expenses.filter((e) => e.category === c).reduce((a, e) => a + e.amount, 0),
  })).filter((x) => x.sum > 0);
  const max = Math.max(1, ...byCat.map((x) => x.sum));
  const money = (n: number) => formatMoney(n, trip.currency);
  const over = trip.budget != null && total > trip.budget;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return;
    void addExpense({ tripId: trip.id, date, category, description: description.trim() || category, amount: n });
    setDescription("");
    setAmount("");
  };

  return (
    <div className="budget">
      <div className="budget-total">
        <div>
          <span className="label">Spent</span>
          <strong className={over ? "over" : ""}>{money(total)}</strong>
        </div>
        <label>
          <span className="label">Budget</span>
          <input
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            placeholder="Set a budget"
            value={trip.budget ?? ""}
            onChange={(e) => void updateTrip(trip.id, { budget: e.target.value ? Number(e.target.value) : undefined })}
          />
        </label>
      </div>
      {trip.budget != null && trip.budget > 0 && (
        <div className="budget-progress">
          <div className="bar">
            <div className={over ? "over" : ""} style={{ width: `${Math.min(100, (total / trip.budget) * 100)}%` }} />
          </div>
          <span>{over ? `${money(total - trip.budget)} over` : `${money(trip.budget - total)} left`}</span>
        </div>
      )}

      {byCat.length > 0 && (
        <ul className="cats">
          {byCat.map((c) => (
            <li key={c.category}>
              <span>{c.category}</span>
              <div className="bar">
                <div style={{ width: `${(c.sum / max) * 100}%` }} />
              </div>
              <span className="num">{money(c.sum)}</span>
            </li>
          ))}
        </ul>
      )}

      <form className="expense-form" onSubmit={submit}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required aria-label="Date" />
        <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} aria-label="Category">
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <input className="grow" placeholder="What was it?" value={description} onChange={(e) => setDescription(e.target.value)} />
        <input
          type="number"
          min="0"
          step="any"
          inputMode="decimal"
          placeholder={`Amount (${trip.currency})`}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
          aria-label="Amount"
        />
        <button className="btn primary">Add</button>
      </form>

      {expenses.length === 0 ? (
        <p className="empty">No expenses yet. Add one above, or import a booking with a price.</p>
      ) : (
        <ul className="expenses">
          {expenses.map((e) => (
            <li key={e.id}>
              <div>
                <strong>{e.description}</strong>
                <span>
                  {formatDay(e.date)} · {e.category}
                </span>
              </div>
              <span className="num">{money(e.amount)}</span>
              <button className="icon-btn" aria-label={`Delete ${e.description}`} onClick={() => void deleteExpense(e.id)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
