import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// MapLibre ships its worker as a separate module; hand it the bundled URL.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { useEffect, useRef, useState } from "react";

export interface MapStop {
  id: string;
  lat: number;
  lon: number;
  label: string;
  color: string;
  title: string;
}

export interface MapLine {
  id: string;
  color: string;
  line: [number, number][];
  /** Dashed when the line is a straight-line guess rather than a real route. */
  dashed: boolean;
}

interface Props {
  stops: MapStop[];
  lines: MapLine[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

maplibregl.setWorkerUrl(workerUrl);

const STYLE = "https://tiles.openfreemap.org/styles/liberty";

export function MapView({ stops, lines, selectedId, onSelect }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef(new Map<string, maplibregl.Marker>());
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const map = new maplibregl.Map({
      container: el.current!,
      style: STYLE,
      center: [0, 20],
      zoom: 1.2,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.GeolocateControl({ trackUserLocation: true }), "top-right");

    map.on("load", () => {
      map.addSource("routes", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      const base = {
        type: "line" as const,
        source: "routes",
        layout: { "line-cap": "round" as const, "line-join": "round" as const },
      };
      map.addLayer({
        ...base,
        id: "routes-solid",
        filter: ["!", ["get", "dashed"]],
        paint: { "line-color": ["get", "color"], "line-width": 4, "line-opacity": 0.8 },
      });
      map.addLayer({
        ...base,
        id: "routes-dashed",
        filter: ["get", "dashed"],
        paint: { "line-color": ["get", "color"], "line-width": 3, "line-opacity": 0.7, "line-dasharray": [1, 2] },
      });
      setReady(true);
    });
    // The style itself failing to load (offline, first visit) leaves a blank map.
    map.on("error", (e) => {
      if (!map.isStyleLoaded() && /style|fetch/i.test(String(e.error?.message))) setFailed(true);
    });

    // The panel is hidden on phones until its tab is opened; MapLibre only
    // tracks window resizes, so watch the container itself.
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(el.current!);

    const held = markers.current;
    return () => {
      ro.disconnect();
      held.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const seen = new Set<string>();
    for (const s of stops) {
      seen.add(s.id);
      let m = markers.current.get(s.id);
      if (!m) {
        const node = document.createElement("button");
        node.className = "map-pin";
        node.addEventListener("click", (ev) => {
          ev.stopPropagation();
          onSelectRef.current(s.id);
        });
        m = new maplibregl.Marker({ element: node, anchor: "bottom" }).setLngLat([s.lon, s.lat]).addTo(map);
        markers.current.set(s.id, m);
      }
      m.setLngLat([s.lon, s.lat]);
      const node = m.getElement();
      node.textContent = s.label;
      node.title = s.title;
      node.setAttribute("aria-label", s.title);
      node.style.setProperty("--pin", s.color);
      node.classList.toggle("selected", s.id === selectedId);
      node.style.zIndex = s.id === selectedId ? "2" : "1";
    }
    for (const [id, m] of markers.current) {
      if (!seen.has(id)) {
        m.remove();
        markers.current.delete(id);
      }
    }
  }, [stops, selectedId]);

  // Route lines
  useEffect(() => {
    if (!ready) return;
    const src = mapRef.current?.getSource("routes") as maplibregl.GeoJSONSource | undefined;
    src?.setData({
      type: "FeatureCollection",
      features: lines
        .filter((l) => l.line.length > 1)
        .map((l) => ({
          type: "Feature",
          properties: { color: l.color, dashed: l.dashed },
          geometry: { type: "LineString", coordinates: l.line },
        })),
    });
  }, [lines, ready]);

  // Refit when the set of visible stops (or their positions) changes.
  const fitKey = stops.map((s) => `${s.id}:${s.lat.toFixed(4)},${s.lon.toFixed(4)}`).join("|");
  useEffect(() => {
    const map = mapRef.current;
    if (!map || stops.length === 0) return;
    if (stops.length === 1) {
      map.easeTo({ center: [stops[0].lon, stops[0].lat], zoom: 13, duration: 600 });
      return;
    }
    const b = new maplibregl.LngLatBounds();
    stops.forEach((s) => b.extend([s.lon, s.lat]));
    map.fitBounds(b, { padding: 64, maxZoom: 15, duration: 600 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  // Bring a selected stop into view without changing zoom much.
  useEffect(() => {
    const map = mapRef.current;
    const s = stops.find((x) => x.id === selectedId);
    if (!map || !s) return;
    if (!map.getBounds().contains([s.lon, s.lat])) {
      map.easeTo({ center: [s.lon, s.lat], duration: 500 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return (
    <div className="map-wrap">
      <div ref={el} className="map" />
      {failed && <div className="map-msg">Map tiles couldn't load. Your stops are still saved.</div>}
    </div>
  );
}
