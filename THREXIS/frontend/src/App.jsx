
import { Routes, Route, Navigate } from "react-router-dom";

import SidebarLayout from "./components/SidebarLayout";

import Overview from "./pages/Overview";
import LiveNetwork from "./pages/LiveNetwork";
import Devices from "./pages/Devices";
import ThreatDetection from "./pages/ThreatDetection";
import SecurityAlerts from "./pages/SecurityAlerts";
import AttackMap from "./pages/AttackMap";
import AIAnalysis from "./pages/AIAnalysis";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";

// Read the saved default landing page from Settings
function DefaultLandingPage() {
  let landingPage = "overview";

  try {
    const savedSettings = JSON.parse(
      localStorage.getItem("threxis_settings") || "{}"
    );

    const allowedPages = [
      "overview",
      "live-network",
      "threat-detection",
      "security-alerts",
    ];

    if (allowedPages.includes(savedSettings.landingPage)) {
      landingPage = savedSettings.landingPage;
    }
  } catch (error) {
    console.error("Unable to read default landing page:", error);
  }

  // Overview is already the root page
  if (landingPage === "overview") {
    return <Overview />;
  }

  return <Navigate to={`/${landingPage}`} replace />;
}

function App() {
  return (
    <Routes>
      <Route element={<SidebarLayout />}>
        <Route path="/" element={<DefaultLandingPage />} />
        <Route path="/live-network" element={<LiveNetwork />} />
        <Route path="/devices" element={<Devices />} />
        <Route path="/threat-detection" element={<ThreatDetection />} />
        <Route path="/security-alerts" element={<SecurityAlerts />} />
        <Route path="/attack-map" element={<AttackMap />} />
        <Route path="/ai-analysis" element={<AIAnalysis />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
    </Routes>
  );
}

export default App;
