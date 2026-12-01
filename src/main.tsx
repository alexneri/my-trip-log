import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Route, Routes } from "react-router-dom";
import "./styles.css";
import { SettingsPage } from "./pages/SettingsPage";
import { TripList } from "./pages/TripList";
import { TripView } from "./pages/TripView";

// HashRouter keeps deep links working on any static host without rewrites.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HashRouter>
      <Routes>
        <Route path="/" element={<TripList />} />
        <Route path="/trip/:tripId" element={<TripView />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Routes>
    </HashRouter>
  </StrictMode>,
);
