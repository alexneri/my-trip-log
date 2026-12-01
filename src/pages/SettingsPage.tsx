import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { saveSettings } from "../db";
import { exportBackup, importBackup, parseBackup } from "../lib/backup";
import { today } from "../lib/dates";
import { useSettings } from "../lib/ui";

export function SettingsPage() {
  const s = useSettings();
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const googleMissing = s.placeProvider === "google" && !s.googleApiKey.trim();

  const download = async () => {
    const blob = new Blob([JSON.stringify(await exportBackup(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `my-trip-log-${today()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const restore = async (f: File) => {
    try {
      const r = await importBackup(parseBackup(await f.text()));
      setMsg({ ok: true, text: `Merged ${r.written} of ${r.total} records. The rest were already up to date.` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Import failed" });
    }
  };

  return (
    <div className="page narrow">
      <header className="page-head">
        <h1>Settings</h1>
        <Link className="btn ghost" to="/">
          Done
        </Link>
      </header>

      <section className="card">
        <h2>Place search</h2>
        <label className="radio">
          <input type="radio" checked={s.placeProvider === "osm"} onChange={() => void saveSettings({ placeProvider: "osm" })} />
          <span>
            <strong>OpenStreetMap</strong>
            <span>Free, no key. Best for addresses and landmarks.</span>
          </span>
        </label>
        <label className="radio">
          <input type="radio" checked={s.placeProvider === "google"} onChange={() => void saveSettings({ placeProvider: "google" })} />
          <span>
            <strong>Google Places</strong>
            <span>Better coverage of restaurants and shops. Needs your own API key, billed by Google.</span>
          </span>
        </label>
        {s.placeProvider === "google" && (
          <label>
            Google Maps Platform API key
            <input
              type="password"
              autoComplete="off"
              value={s.googleApiKey}
              onChange={(e) => void saveSettings({ googleApiKey: e.target.value })}
              placeholder="AIza…"
            />
            <span className={`hint ${googleMissing ? "warn" : ""}`}>
              {googleMissing
                ? "No key yet, so search is still using OpenStreetMap."
                : "Enable “Places API (New)” for this key and restrict it to this site's address."}
            </span>
          </label>
        )}
      </section>

      <section className="card">
        <h2>Booking import</h2>
        <label>
          Anthropic API key
          <input
            type="password"
            autoComplete="off"
            value={s.anthropicApiKey}
            onChange={(e) => void saveSettings({ anthropicApiKey: e.target.value })}
            placeholder="sk-ant-…"
          />
          <span className="hint">Used to read pasted confirmations. Requests go from this browser straight to Anthropic.</span>
        </label>
        <label>
          Model
          <input value={s.importModel} onChange={(e) => void saveSettings({ importModel: e.target.value.trim() })} />
        </label>
      </section>

      <section className="card">
        <h2>Backup and transfer</h2>
        <p className="hint">
          Trips live in this browser. Export a file and import it on another device to move them; importing merges, and the newer
          edit of each item wins. API keys are never included.
        </p>
        <div className="row">
          <button className="btn" onClick={() => void download()}>
            Export backup
          </button>
          <button className="btn" onClick={() => file.current?.click()}>
            Import backup
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void restore(f);
              e.target.value = "";
            }}
          />
        </div>
        {msg && <p className={msg.ok ? "hint" : "error"}>{msg.text}</p>}
      </section>
    </div>
  );
}
