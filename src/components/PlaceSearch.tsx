import { useEffect, useRef, useState } from "react";
import type { LatLon } from "../lib/geo";
import { getPlaceProvider, type Place } from "../lib/places";
import { useSettings } from "../lib/ui";

interface Props {
  near?: LatLon;
  placeholder?: string;
  onPick: (place: Place) => void;
  /** Add the typed text as a stop with no location. */
  onPickText: (text: string) => void;
}

export function PlaceSearch({ near, placeholder = "Add a place", onPick, onPickText }: Props) {
  const settings = useSettings();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const nearRef = useRef(near);
  nearRef.current = near;

  const provider = getPlaceProvider(settings);
  const providerKey = `${provider.id}:${settings.googleApiKey}`;
  const providerRef = useRef(provider);
  providerRef.current = provider;

  useEffect(() => {
    const query = q.trim();
    if (query.length < 3) {
      setResults([]);
      setState("idle");
      return;
    }
    const ctl = new AbortController();
    setState("loading");
    const t = setTimeout(() => {
      providerRef.current
        .search(query, { near: nearRef.current, signal: ctl.signal })
        .then((r) => {
          setResults(r);
          setActive(0);
          setState("done");
        })
        .catch((e) => {
          if (ctl.signal.aborted) return;
          setResults([]);
          setError(e instanceof Error ? e.message : "Search failed");
          setState("error");
        });
    }, 350);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q, providerKey]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const reset = () => {
    setQ("");
    setResults([]);
    setOpen(false);
  };
  const text = q.trim();
  // The free-text option sits after the results.
  const optionCount = results.length + (text ? 1 : 0);

  const choose = (i: number) => {
    if (i < results.length) onPick(results[i]);
    else if (text) onPickText(text);
    reset();
  };

  return (
    <div className="search" ref={box}>
      <input
        type="search"
        value={q}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, optionCount - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter" && optionCount > 0) {
            e.preventDefault();
            choose(Math.min(active, optionCount - 1));
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {open && text && (
        <ul className="search-results" role="listbox">
          {state === "loading" && <li className="search-status">Searching {provider.label}…</li>}
          {state === "error" && <li className="search-status error">{error}</li>}
          {state === "done" && results.length === 0 && <li className="search-status">No matches on {provider.label}.</li>}
          {results.map((r, i) => (
            <li key={r.id} role="option" aria-selected={i === active}>
              <button className={i === active ? "active" : ""} onMouseEnter={() => setActive(i)} onClick={() => choose(i)}>
                <strong>{r.name}</strong>
                <span>{r.address}</span>
              </button>
            </li>
          ))}
          <li role="option" aria-selected={active === results.length}>
            <button
              className={active === results.length ? "active" : ""}
              onMouseEnter={() => setActive(results.length)}
              onClick={() => choose(results.length)}
            >
              <strong>Add “{text}”</strong>
              <span>Without a map location</span>
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
