
import { useEffect, useState } from "react";
import {
  Settings as SettingsIcon,
  SlidersHorizontal,
  ShieldCheck,
  Network,
  Bell,
  BrainCircuit,
  Database,
  Monitor,
  LockKeyhole,
  Save,
  RotateCcw,
  Activity,
  Server,
  HardDrive,
  CheckCircle2,
  AlertTriangle,
  Trash2,
} from "lucide-react";

const API = "http://127.0.0.1:5000";

const DEFAULT_SETTINGS = {
  refreshInterval: 5,
  landingPage: "overview",
  timeFormat: "24",
  autoDetection: true,
  shapEnabled: true,
  notifications: true,
  soundAlerts: false,
  highRiskAlerts: true,
  retentionDays: 30,
  maskIPs: false,
  compactLayout: false,
};

const sections = [
  { id: "general", label: "General", icon: SlidersHorizontal },
  { id: "detection", label: "Threat Detection", icon: ShieldCheck },
  { id: "network", label: "Network", icon: Network },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "ai", label: "AI & ML", icon: BrainCircuit },
  { id: "storage", label: "Data & Storage", icon: Database },
  { id: "system", label: "System Health", icon: Monitor },
  { id: "security", label: "Security & Privacy", icon: LockKeyhole },
];

const inputClass =
  "w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-200 outline-none transition focus:border-blue-500";

// Safely find a field inside backend response objects.
function findField(data, fieldNames, depth = 0) {
  if (!data || typeof data !== "object" || depth > 5) {
    return undefined;
  }

  for (const key of fieldNames) {
    if (
      Object.prototype.hasOwnProperty.call(data, key) &&
      data[key] !== null &&
      data[key] !== undefined
    ) {
      return data[key];
    }
  }

  for (const value of Object.values(data)) {
    if (value && typeof value === "object") {
      const result = findField(value, fieldNames, depth + 1);

      if (result !== undefined) {
        return result;
      }
    }
  }

  return undefined;
}

// Find a private IPv4 address in captured packet information.
function findLocalIP(packetData) {
  const packets = packetData?.data?.packets || packetData?.packets || [];

  const privateIPPattern =
    /\b(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/;

  for (const packet of packets.slice(0, 100)) {
    const possibleValues = [
      packet?.source_ip,
      packet?.destination_ip,
      packet?.src_ip,
      packet?.dst_ip,
      packet?.source,
      packet?.destination,
    ];

    for (const value of possibleValues) {
      if (!value) continue;

      const match = String(value).match(privateIPPattern);

      if (match) {
        return match[0];
      }
    }
  }

  return undefined;
}

function Toggle({ checked, onChange, disabled = false }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${
        checked ? "bg-blue-600" : "bg-slate-700"
      } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
      aria-pressed={checked}
    >
      <span
        className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
          checked ? "left-6" : "left-1"
        }`}
      />
    </button>
  );
}

function SettingRow({ title, description, children }) {
  return (
    <div className="flex flex-col justify-between gap-3 border-b border-slate-800 py-5 last:border-0 sm:flex-row sm:items-center">
      <div>
        <h4 className="text-sm font-medium text-slate-200">{title}</h4>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          {description}
        </p>
      </div>
      <div className="sm:min-w-[190px] sm:max-w-[220px]">{children}</div>
    </div>
  );
}

function SectionCard({ title, description, children }) {
  return (
    <section className="rounded-xl border border-slate-800 bg-[#111c2e] p-5 sm:p-6">
      <div className="mb-2 border-b border-slate-800 pb-4">
        <h3 className="text-base font-semibold text-slate-100">{title}</h3>
        <p className="mt-1 text-xs text-slate-500">{description}</p>
      </div>
      {children}
    </section>
  );
}

function StatCard({ icon: Icon, label, value, color = "text-blue-400" }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#111c2e] p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500">{label}</span>
        <Icon size={18} className={color} />
      </div>
      <p className="mt-3 text-lg font-semibold text-slate-100">{value}</p>
    </div>
  );
}

function InfoNote({ children, warning = false }) {
  return (
    <div
      className={`mt-4 flex gap-2 rounded-lg border p-3 text-xs leading-relaxed ${
        warning
          ? "border-amber-500/20 bg-amber-500/5 text-amber-300"
          : "border-blue-500/20 bg-blue-500/5 text-blue-300"
      }`}
    >
      {warning && <AlertTriangle size={15} className="mt-0.5 shrink-0" />}
      <span>{children}</span>
    </div>
  );
}

export default function Settings() {
  const [activeSection, setActiveSection] = useState("general");
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);
  const [system, setSystem] = useState(null);
  const [network, setNetwork] = useState(null);
  const [backendStatus, setBackendStatus] = useState("Checking...");
  const [confirmClear, setConfirmClear] = useState(false);
  const [lastChecked, setLastChecked] = useState(null);

  // Load saved browser preferences.
  useEffect(() => {
    try {
      const stored = localStorage.getItem("threxis_settings");

      if (stored) {
        const parsed = JSON.parse(stored);
        setSettings({ ...DEFAULT_SETTINGS, ...parsed });
      }
    } catch (error) {
      console.error("Unable to load THREXIS settings:", error);
    }
  }, []);

  // Fetch live backend health and network information.
  useEffect(() => {
    let mounted = true;

    const fetchHealth = async () => {
      try {
        const responses = await Promise.allSettled([
          fetch(`${API}/api/health`),
          fetch(`${API}/api/network/stats`),
          fetch(`${API}/api/packets/live`),
        ]);

        if (!mounted) return;

        let healthData = null;
        let networkData = null;
        let packetData = null;

        const healthResult = responses[0];
        const networkResult = responses[1];
        const packetResult = responses[2];

        if (
          healthResult.status === "fulfilled" &&
          healthResult.value.ok
        ) {
          healthData = await healthResult.value.json();
          setSystem(healthData);
          setBackendStatus("Connected");
        } else {
          setSystem(null);
          setBackendStatus("Disconnected");
        }

        if (
          networkResult.status === "fulfilled" &&
          networkResult.value.ok
        ) {
          networkData = await networkResult.value.json();
        }

        if (
          packetResult.status === "fulfilled" &&
          packetResult.value.ok
        ) {
          packetData = await packetResult.value.json();
        }

        if (!mounted) return;

        const networkInfo =
          networkData?.network || networkData?.data || networkData || {};

        // Search all available backend responses for actual values.
        const sources = [
          networkInfo,
          networkData,
          healthData,
          packetData?.data,
          packetData,
        ];

        const getValue = (keys) => {
          for (const source of sources) {
            const value = findField(source, keys);

            if (value !== undefined) return value;
          }

          return undefined;
        };

        const interfaceValue = getValue([
          "interface",
          "interface_name",
          "monitoring_interface",
          "wifi_interface",
        ]);

        const localIPValue =
          getValue([
            "local_ip",
            "ip",
            "local_address",
            "host_ip",
          ]) || findLocalIP(packetData);

        const monitoringValue = getValue([
          "monitoring",
          "is_running",
          "capture_running",
          "is_capturing",
          "running",
          "active",
        ]);

        const packetCount =
          findField(packetData?.data, ["total_packets"]) ??
          findField(packetData, ["total_packets"]) ??
          findField(networkInfo, ["total_packets"]) ??
          0;

        setNetwork({
          interface:
            typeof interfaceValue === "string"
              ? interfaceValue
              : "Wi-Fi (backend configured)",

          local_ip:
            typeof localIPValue === "string"
              ? localIPValue
              : "Not available",

          monitoring:
            typeof monitoringValue === "boolean"
              ? monitoringValue
              : null,

          total_packets: Number(packetCount) || 0,
        });

        setLastChecked(new Date());
      } catch (error) {
        if (mounted) {
          console.error("Settings API error:", error);
          setBackendStatus("Disconnected");
          setSystem(null);
          setNetwork(null);
        }
      }
    };

    fetchHealth();

    const interval = setInterval(
      fetchHealth,
      Math.max(3000, settings.refreshInterval * 1000)
    );

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [settings.refreshInterval]);

  const update = (key, value) => {
    setSettings((previous) => ({
      ...previous,
      [key]: value,
    }));

    setSaved(false);
  };

  const saveSettings = () => {
    try {
      localStorage.setItem("threxis_settings", JSON.stringify(settings));
      setSaved(true);
    } catch (error) {
      alert("Unable to save settings in this browser.");
    }
  };

  const resetSettings = () => {
    setSettings(DEFAULT_SETTINGS);
    localStorage.setItem(
      "threxis_settings",
      JSON.stringify(DEFAULT_SETTINGS)
    );
    setSaved(true);
  };

  const clearLocalSettings = () => {
    localStorage.removeItem("threxis_settings");
    setSettings(DEFAULT_SETTINGS);
    setConfirmClear(false);
    setSaved(false);
  };

  const monitoringLabel =
    network?.monitoring === true
      ? "Active"
      : network?.monitoring === false
        ? "Inactive"
        : "Status unavailable";

  const renderContent = () => {
    switch (activeSection) {
      case "general":
        return (
          <SectionCard
            title="General Preferences"
            description="Customize your THREXIS dashboard experience."
          >
            <SettingRow
              title="Dashboard Auto Refresh"
              description="How frequently this settings page refreshes backend information."
            >
              <select
                className={inputClass}
                value={settings.refreshInterval}
                onChange={(e) =>
                  update("refreshInterval", Number(e.target.value))
                }
              >
                <option value={3}>Every 3 seconds</option>
                <option value={5}>Every 5 seconds</option>
                <option value={10}>Every 10 seconds</option>
                <option value={30}>Every 30 seconds</option>
                <option value={60}>Every minute</option>
              </select>
            </SettingRow>

            <SettingRow
              title="Default Landing Page"
              description="Preferred page when launching the dashboard."
            >
              <select
                className={inputClass}
                value={settings.landingPage}
                onChange={(e) => update("landingPage", e.target.value)}
              >
                <option value="overview">Overview</option>
                <option value="live-network">Live Network</option>
                <option value="threat-detection">Threat Detection</option>
                <option value="security-alerts">Security Alerts</option>
                <option value="attack-map">Attack Origin Map</option>
              </select>
            </SettingRow>

            <SettingRow
              title="Time Format"
              description="Preferred timestamp display format."
            >
              <select
                className={inputClass}
                value={settings.timeFormat}
                onChange={(e) => update("timeFormat", e.target.value)}
              >
                <option value="24">24-hour format</option>
                <option value="12">12-hour format</option>
              </select>
            </SettingRow>

            <SettingRow
              title="Compact Layout"
              description="Save your preference for a more compact dashboard."
            >
              <Toggle
                checked={settings.compactLayout}
                onChange={(value) => update("compactLayout", value)}
              />
            </SettingRow>

            <InfoNote>
              These preferences are saved in this browser. Applying them
              globally across every dashboard page requires those pages to
              read the saved settings.
            </InfoNote>
          </SectionCard>
        );

      case "detection":
        return (
          <SectionCard
            title="Threat Detection Configuration"
            description="Current THREXIS live detection configuration."
          >
            <SettingRow
              title="Automatic Detection Preference"
              description="Save your preferred automatic detection setting."
            >
              <Toggle
                checked={settings.autoDetection}
                onChange={(value) => update("autoDetection", value)}
              />
            </SettingRow>

            <SettingRow
              title="High Risk Classification"
              description="Flows with attack probability greater than 90%."
            >
              <span className="text-sm font-semibold text-red-400">
                HIGH · &gt; 90%
              </span>
            </SettingRow>

            <SettingRow
              title="Medium Risk Classification"
              description="Flows with attack probability greater than 85%, up to 90%."
            >
              <span className="text-sm font-semibold text-orange-400">
                MEDIUM · &gt; 85% to 90%
              </span>
            </SettingRow>

            <SettingRow
              title="Normal Traffic"
              description="Flows with attack probability of 85% or below."
            >
              <span className="text-sm font-semibold text-emerald-400">
                NORMAL · ≤ 85%
              </span>
            </SettingRow>

            <InfoNote warning>
              Risk thresholds are currently defined in the Flask backend.
              These values are displayed here for reference; changing browser
              preferences does not change the backend detection thresholds.
            </InfoNote>
          </SectionCard>
        );

      case "network":
        return (
          <SectionCard
            title="Network Configuration"
            description="Live network information received from the backend."
          >
            <SettingRow
              title="Monitoring Interface"
              description="Network interface configured in the backend."
            >
              <span className="text-sm text-slate-300">
                {network?.interface || "Loading..."}
              </span>
            </SettingRow>

            <SettingRow
              title="Local IP Address"
              description="Local network address detected by THREXIS."
            >
              <span className="font-mono text-sm text-blue-300">
                {network?.local_ip || "Loading..."}
              </span>
            </SettingRow>

            <SettingRow
              title="Monitoring Status"
              description="Current network packet capture state."
            >
              <span
                className={`text-sm font-medium ${
                  network?.monitoring === true
                    ? "text-emerald-400"
                    : network?.monitoring === false
                      ? "text-red-400"
                      : "text-amber-400"
                }`}
              >
                ● {monitoringLabel}
              </span>
            </SettingRow>

            <SettingRow
              title="Total Captured Packets"
              description="Packet count reported by the live packet endpoint."
            >
              <span className="font-mono text-sm text-blue-300">
                {(network?.total_packets ?? 0).toLocaleString()}
              </span>
            </SettingRow>

            <SettingRow
              title="Backend Connection"
              description="Connection between the dashboard and Flask API."
            >
              <span
                className={`text-sm font-medium ${
                  backendStatus === "Connected"
                    ? "text-emerald-400"
                    : "text-red-400"
                }`}
              >
                {backendStatus}
              </span>
            </SettingRow>

            <InfoNote warning>
              Network interface changes require backend configuration.
              Monitoring status is shown only when the backend provides an
              explicit running-state value. Packet totals alone do not prove
              that packet capture is currently running.
            </InfoNote>
          </SectionCard>
        );

      case "notifications":
        return (
          <SectionCard
            title="Notification Preferences"
            description="Manage notification preferences for the dashboard."
          >
            <SettingRow
              title="Enable Notifications"
              description="Save your preference for dashboard notifications."
            >
              <Toggle
                checked={settings.notifications}
                onChange={(value) => update("notifications", value)}
              />
            </SettingRow>

            <SettingRow
              title="High Risk Alerts"
              description="Save your preference for high-risk alert notifications."
            >
              <Toggle
                checked={settings.highRiskAlerts}
                onChange={(value) => update("highRiskAlerts", value)}
                disabled={!settings.notifications}
              />
            </SettingRow>

            <SettingRow
              title="Sound Alerts"
              description="Save your preference for supported sound notifications."
            >
              <Toggle
                checked={settings.soundAlerts}
                onChange={(value) => update("soundAlerts", value)}
                disabled={!settings.notifications}
              />
            </SettingRow>

            <InfoNote>
              Notification preferences are stored locally. Browser
              notifications and sound playback need to be connected to the
              alert events before they become active.
            </InfoNote>
          </SectionCard>
        );

      case "ai":
        return (
          <SectionCard
            title="AI & Machine Learning"
            description="Information and preferences for the THREXIS detection model."
          >
            <SettingRow
              title="Detection Model"
              description="Machine learning model used for flow classification."
            >
              <span className="text-sm font-semibold text-slate-200">
                XGBoost
              </span>
            </SettingRow>

            <SettingRow
              title="Model File"
              description="Configured model artifact."
            >
              <span className="break-all font-mono text-xs text-slate-400">
                threxis_xgboost.json
              </span>
            </SettingRow>

            <SettingRow
              title="SHAP Explanations Preference"
              description="Save your preference for displaying feature explanations."
            >
              <Toggle
                checked={settings.shapEnabled}
                onChange={(value) => update("shapEnabled", value)}
              />
            </SettingRow>

            <SettingRow
              title="Model API Status"
              description="Backend availability."
            >
              <span
                className={`text-sm ${
                  backendStatus === "Connected"
                    ? "text-emerald-400"
                    : "text-red-400"
                }`}
              >
                {backendStatus}
              </span>
            </SettingRow>

            <InfoNote>
              The XGBoost model and SHAP explainer are loaded by the backend.
              The SHAP toggle currently saves a display preference only.
            </InfoNote>
          </SectionCard>
        );

      case "storage":
        return (
          <SectionCard
            title="Data & Storage"
            description="Manage local preferences and data retention preferences."
          >
            <SettingRow
              title="History Retention Preference"
              description="Preferred retention period for detection history."
            >
              <select
                className={inputClass}
                value={settings.retentionDays}
                onChange={(e) =>
                  update("retentionDays", Number(e.target.value))
                }
              >
                <option value={7}>7 days</option>
                <option value={30}>30 days</option>
                <option value={60}>60 days</option>
                <option value={90}>90 days</option>
                <option value={365}>1 year</option>
              </select>
            </SettingRow>

            <SettingRow
              title="Export Reports"
              description="Download report data from the Reports module."
            >
              <span className="text-sm text-emerald-400">
                Available in Reports
              </span>
            </SettingRow>

            <SettingRow
              title="Browser Preferences"
              description="Preferences currently stored in this browser."
            >
              <span className="text-sm text-blue-300">
                {localStorage.getItem("threxis_settings")
                  ? "Saved"
                  : "Not saved"}
              </span>
            </SettingRow>

            <SettingRow
              title="Clear Local Settings"
              description="Remove saved browser preferences and restore defaults."
            >
              <button
                onClick={() => setConfirmClear(true)}
                className="flex items-center gap-2 rounded-lg border border-red-500/30 px-3 py-2 text-xs font-medium text-red-400 transition hover:bg-red-500/10"
              >
                <Trash2 size={14} />
                Clear Settings
              </button>
            </SettingRow>

            {confirmClear && (
              <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/5 p-4">
                <p className="text-sm text-slate-200">
                  Are you sure you want to remove locally saved preferences?
                </p>

                <div className="mt-3 flex gap-2">
                  <button
                    onClick={clearLocalSettings}
                    className="rounded-lg bg-red-600 px-3 py-2 text-xs text-white hover:bg-red-500"
                  >
                    Confirm Reset
                  </button>

                  <button
                    onClick={() => setConfirmClear(false)}
                    className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <InfoNote warning>
              Changing the retention preference does not currently delete
              historical records from the backend database.
            </InfoNote>
          </SectionCard>
        );

      case "system":
        return (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <StatCard
                icon={Server}
                label="Backend API"
                value={backendStatus}
                color={
                  backendStatus === "Connected"
                    ? "text-emerald-400"
                    : "text-red-400"
                }
              />

              <StatCard
                icon={Activity}
                label="Network Monitor"
                value={monitoringLabel}
                color={
                  network?.monitoring === true
                    ? "text-emerald-400"
                    : "text-amber-400"
                }
              />

              <StatCard
                icon={BrainCircuit}
                label="Detection Engine"
                value={system ? "API responding" : "Unavailable"}
                color="text-purple-400"
              />
            </div>

            <SectionCard
              title="System Information"
              description="Live information received from the Flask backend."
            >
              <SettingRow
                title="API Health"
                description="Response from the Flask health endpoint."
              >
                <span className="text-sm text-slate-300">
                  {system?.status || backendStatus}
                </span>
              </SettingRow>

              <SettingRow
                title="Project"
                description="Connected backend application."
              >
                <span className="text-sm text-slate-300">
                  {system?.project || "THREXIS"}
                </span>
              </SettingRow>

              <SettingRow
                title="Model"
                description="Backend machine learning model."
              >
                <span className="text-sm text-slate-300">
                  {system?.model || "XGBoost"}
                </span>
              </SettingRow>

              <SettingRow
                title="Packet Monitor"
                description="Packet monitoring component status."
              >
                <span className="text-sm text-slate-300">
                  {system?.packet_monitor || "Unknown"}
                </span>
              </SettingRow>

              <SettingRow
                title="Device Inventory"
                description="Device inventory component status."
              >
                <span className="text-sm text-slate-300">
                  {system?.device_inventory || "Unknown"}
                </span>
              </SettingRow>

              <SettingRow
                title="Captured Packets"
                description="Total packets reported by the live endpoint."
              >
                <span className="font-mono text-sm text-blue-300">
                  {(network?.total_packets ?? 0).toLocaleString()}
                </span>
              </SettingRow>

              <SettingRow
                title="Last Backend Check"
                description="Most recent successful backend check."
              >
                <span className="text-sm text-slate-300">
                  {lastChecked
                    ? lastChecked.toLocaleTimeString()
                    : "Not available"}
                </span>
              </SettingRow>
            </SectionCard>
          </>
        );

      case "security":
        return (
          <SectionCard
            title="Security & Privacy"
            description="Privacy preferences for information displayed in the dashboard."
          >
            <SettingRow
              title="Mask IP Addresses"
              description="Save your preference to hide IP addresses in supported views."
            >
              <Toggle
                checked={settings.maskIPs}
                onChange={(value) => update("maskIPs", value)}
              />
            </SettingRow>

            <SettingRow
              title="Session Timeout"
              description="Automatic logout requires authentication support."
            >
              <span className="text-xs text-slate-500">
                Not configured
              </span>
            </SettingRow>

            <SettingRow
              title="Audit Logs"
              description="Security event history is available in detection and alerts modules."
            >
              <span className="text-xs text-emerald-400">
                Detection history available
              </span>
            </SettingRow>

            <InfoNote>
              IP masking is currently a saved preference. Individual
              dashboard modules must read this preference to hide addresses.
            </InfoNote>
          </SectionCard>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen space-y-6 bg-[#0b1220] p-4 text-slate-200 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-blue-400">
            <SettingsIcon size={15} />
            System Configuration
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Settings
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Configure detection, network monitoring and system preferences.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={resetSettings}
            className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300 transition hover:bg-slate-800"
          >
            <RotateCcw size={15} />
            Reset Defaults
          </button>

          <button
            onClick={saveSettings}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-500"
          >
            <Save size={15} />
            Save Changes
          </button>
        </div>
      </div>

      {/* Saved notification */}
      {saved && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
          <CheckCircle2 size={17} />
          Settings saved successfully in this browser.
        </div>
      )}

      {/* Status cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          icon={Server}
          label="Backend Status"
          value={backendStatus}
          color={
            backendStatus === "Connected"
              ? "text-emerald-400"
              : "text-red-400"
          }
        />

        <StatCard
          icon={ShieldCheck}
          label="Detection Preference"
          value={settings.autoDetection ? "Enabled" : "Disabled"}
          color="text-emerald-400"
        />

        <StatCard
          icon={HardDrive}
          label="Local Preferences"
          value="Browser Storage"
          color="text-purple-400"
        />
      </div>

      {/* Settings layout */}
      <div className="grid items-start gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="rounded-xl border border-slate-800 bg-[#111c2e] p-3">
          <p className="px-3 pb-3 pt-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            Configuration
          </p>

          <nav className="flex gap-1 overflow-x-auto lg:flex-col">
            {sections.map((section) => {
              const Icon = section.icon;
              const active = activeSection === section.id;

              return (
                <button
                  key={section.id}
                  onClick={() => setActiveSection(section.id)}
                  className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-3 text-left text-sm transition lg:w-full ${
                    active
                      ? "bg-blue-600/15 font-medium text-blue-400 ring-1 ring-blue-500/20"
                      : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                  }`}
                >
                  <Icon size={17} />
                  <span>{section.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="min-w-0 space-y-5">
          {renderContent()}

          <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-[#111c2e] p-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-medium text-slate-200">
                Save your configuration
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Changes are stored locally in this browser.
              </p>
            </div>

            <button
              onClick={saveSettings}
              className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-500"
            >
              <Save size={15} />
              Save Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
