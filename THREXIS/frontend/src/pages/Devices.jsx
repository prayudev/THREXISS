
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Monitor, Smartphone, Router, Search, RefreshCw,
  Wifi, AlertCircle, Laptop, Network, ShieldCheck,
  Clock3, Cpu, ShieldAlert, Shield, CheckCircle2,
  XCircle, ChevronDown, ChevronUp, CircleHelp,
  Radio, ScanSearch, History
} from "lucide-react";

const API_URL = "http://127.0.0.1:5000";

const FILTERS = [
  { id: "all", label: "All Devices" },
  { id: "online", label: "Online" },
  { id: "unconfirmed", label: "Unconfirmed" },
  { id: "offline", label: "Offline" },
  { id: "trusted", label: "Trusted" },
  { id: "new", label: "New Devices" },
];

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.message || `Request failed (${response.status})`
    );
  }

  return result;
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString();
}

function formatTime(value) {
  if (!value) return "Never";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleTimeString();
}

function getDeviceType(device) {
  const name = (device.hostname || "").toLowerCase();

  if (
    name.includes("router") ||
    name.includes("gateway") ||
    name.includes("bbrouter")
  ) return "Possible Router";

  if (
    name.includes("phone") ||
    name.includes("iphone") ||
    name.includes("android") ||
    name.includes("mobile")
  ) return "Possible Mobile";

  if (
    name.includes("desktop") ||
    name.includes("laptop") ||
    name.includes("lenovo") ||
    name.includes("windows") ||
    name.includes("macbook")
  ) return "Possible Computer";

  return "Unclassified";
}

function DeviceIcon({ device }) {
  const type = getDeviceType(device);
  const props = {
    size: 19,
    className: "text-cyan-400",
  };

  if (type.includes("Router")) return <Router {...props} />;
  if (type.includes("Mobile")) return <Smartphone {...props} />;
  if (type.includes("Computer")) return <Laptop {...props} />;

  return <Monitor {...props} />;
}

function StatCard({ title, value, subtitle, icon: Icon, color = "cyan" }) {
  const colors = {
    cyan: "border-cyan-500/20 bg-cyan-500/10 text-cyan-400",
    green: "border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
    red: "border-red-500/20 bg-red-500/10 text-red-400",
    yellow: "border-amber-500/20 bg-amber-500/10 text-amber-400",
    blue: "border-blue-500/20 bg-blue-500/10 text-blue-400",
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">{title}</p>
        <div className={`rounded-lg border p-2 ${colors[color]}`}>
          <Icon size={19} />
        </div>
      </div>

      <p className="mt-4 text-3xl font-semibold tracking-tight text-white">
        {value}
      </p>

      <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = {
    online: "border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
    unconfirmed: "border-amber-500/20 bg-amber-500/10 text-amber-400",
    offline: "border-red-500/20 bg-red-500/10 text-red-400",
  };

  const labels = {
    online: "Online",
    unconfirmed: "Unconfirmed",
    offline: "Offline",
  };

  const current = styles[status] ? status : "unconfirmed";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${styles[current]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          current === "online"
            ? "bg-emerald-400"
            : current === "offline"
            ? "bg-red-400"
            : "bg-amber-400"
        }`}
      />
      {labels[current]}
    </span>
  );
}

function Devices() {
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [networkInfo, setNetworkInfo] = useState(null);
  const [scanTime, setScanTime] = useState(null);
  const [scanDuration, setScanDuration] = useState(null);
  const [expandedDevice, setExpandedDevice] = useState(null);
  const [events, setEvents] = useState([]);

  const scanLock = useRef(false);
  const mounted = useRef(false);
  const autoScanStarted = useRef(false);

  const loadInventory = useCallback(async () => {
    try {
      const result = await apiRequest("/api/network/devices");

      if (mounted.current) {
        setDevices(result.devices || []);
      }
    } catch (err) {
      if (mounted.current) setError(err.message);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const result = await apiRequest(
        "/api/network/devices/history?limit=100"
      );

      if (mounted.current) {
        setEvents(result.events || []);
      }
    } catch (err) {
      console.error("Could not load device history:", err);
    }
  }, []);

  const scanDevices = useCallback(async () => {
    if (scanLock.current) return;

    scanLock.current = true;

    if (mounted.current) {
      setLoading(true);
      setError("");
    }

    try {
      const result = await apiRequest(
        "/api/network/devices/scan",
        { method: "POST" }
      );

      if (result.status !== "success" || !Array.isArray(result.devices)) {
        throw new Error(result.message || "Invalid scan response.");
      }

      if (!mounted.current) return;

      setDevices(result.devices);

      setNetworkInfo({
        interface: result.interface,
        local_ip: result.local_ip,
        network: result.network,
      });

      setScanTime(new Date().toISOString());
      setScanDuration(result.scan_duration ?? null);

      await loadHistory();
    } catch (err) {
      if (mounted.current) {
        setError(err.message || "Unable to scan the local network.");
      }
    } finally {
      scanLock.current = false;

      if (mounted.current) {
        setLoading(false);
      }
    }
  }, [loadHistory]);

  useEffect(() => {
    mounted.current = true;

    const initialize = async () => {
      try {
        await Promise.all([loadInventory(), loadHistory()]);
      } finally {
        if (mounted.current) {
          setInitialLoading(false);
        }
      }

      if (mounted.current && !autoScanStarted.current) {
        autoScanStarted.current = true;
        scanDevices();
      }
    };

    initialize();

    return () => {
      mounted.current = false;
    };
  }, [loadInventory, loadHistory, scanDevices]);

  const toggleTrust = async (device) => {
    if (device.is_local_device) return;

    const nextTrusted = !device.trusted;

    try {
      await apiRequest(
        `/api/network/devices/${encodeURIComponent(device.device_id)}/trust`,
        {
          method: "PATCH",
          body: JSON.stringify({ trusted: nextTrusted }),
        }
      );

      setDevices((previous) =>
        previous.map((item) =>
          item.device_id === device.device_id
            ? { ...item, trusted: nextTrusted }
            : item
        )
      );

      await loadHistory();
    } catch (err) {
      setError(err.message);
    }
  };

  const acknowledgeDevice = async (device) => {
    try {
      await apiRequest(
        `/api/network/devices/${encodeURIComponent(device.device_id)}/acknowledge`,
        { method: "PATCH", body: JSON.stringify({}) }
      );

      setDevices((previous) =>
        previous.map((item) =>
          item.device_id === device.device_id
            ? { ...item, is_new: false }
            : item
        )
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const filteredDevices = useMemo(() => {
    const query = search.toLowerCase().trim();

    return devices
      .filter((device) => {
        const matchesSearch = [
          device.ip,
          device.mac,
          device.hostname,
        ].some((value) =>
          (value || "").toLowerCase().includes(query)
        );

        if (!matchesSearch) return false;

        if (filter === "online") return device.status === "online";
        if (filter === "unconfirmed") return device.status === "unconfirmed";
        if (filter === "offline") return device.status === "offline";
        if (filter === "trusted") return device.trusted;
        if (filter === "new") return device.is_new;

        return true;
      })
      .sort((a, b) => {
        const order = {
          online: 0,
          unconfirmed: 1,
          offline: 2,
        };

        if (order[a.status] !== order[b.status]) {
          return (order[a.status] ?? 3) - (order[b.status] ?? 3);
        }

        return (a.ip || "").localeCompare(
          b.ip || "",
          undefined,
          { numeric: true }
        );
      });
  }, [devices, search, filter]);

  const onlineCount = devices.filter(
    (device) => device.status === "online"
  ).length;

  const unconfirmedCount = devices.filter(
    (device) => device.status === "unconfirmed"
  ).length;

  const offlineCount = devices.filter(
    (device) => device.status === "offline"
  ).length;

  const trustedCount = devices.filter(
    (device) => device.trusted
  ).length;

  const newCount = devices.filter(
    (device) => device.is_new
  ).length;

  const knownDevices = devices.filter(
    (device) => device.hostname
  ).length;

  const unknownDevices = devices.length - knownDevices;

  return (
    <div className="space-y-6 text-slate-200">

      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Network size={22} className="text-cyan-400" />
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Network Devices
            </h1>
          </div>

          <p className="mt-2 text-sm text-slate-400">
            Discover, review and manage devices connected to your local network.
          </p>
        </div>

        <button
          onClick={scanDevices}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-sm font-medium text-cyan-300 transition hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={loading ? "animate-spin" : ""}
          />
          {loading ? "Scanning Network..." : "Scan Network"}
        </button>
      </div>

      {/* NETWORK INFORMATION */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4 md:grid-cols-3">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-cyan-500/10 p-2.5">
            <Wifi size={20} className="text-cyan-400" />
          </div>
          <div>
            <p className="text-xs text-slate-500">ACTIVE INTERFACE</p>
            <p className="mt-1 text-sm font-semibold text-white">
              {networkInfo?.interface || "Detecting..."}
            </p>
          </div>
        </div>

        <div>
          <p className="text-xs text-slate-500">LOCAL IP ADDRESS</p>
          <p className="mt-1 font-mono text-sm text-cyan-300">
            {networkInfo?.local_ip || "—"}
          </p>
          {networkInfo?.network && (
            <p className="mt-1 text-xs text-slate-500">
              Network: {networkInfo.network}
            </p>
          )}
        </div>

        <div>
          <p className="text-xs text-slate-500">LAST SUCCESSFUL SCAN</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-300">
            <Clock3 size={14} />
            {formatTime(scanTime)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {scanDuration !== null
              ? `Completed in ${scanDuration}s`
              : "Waiting for first scan"}
          </p>
        </div>
      </div>

      {/* SCAN PROGRESS */}
      {loading && (
        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
          <div className="flex items-center gap-3">
            <ScanSearch size={19} className="animate-pulse text-cyan-400" />
            <div>
              <p className="text-sm font-medium text-cyan-300">
                Discovering local network devices
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Sending ARP discovery requests. Please wait...
              </p>
            </div>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-cyan-400" />
          </div>
        </div>
      )}

      {/* STATISTICS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Devices"
          value={devices.length}
          subtitle="Persistent device inventory"
          icon={Monitor}
        />
        <StatCard
          title="Online"
          value={onlineCount}
          subtitle="Responded to latest scan"
          icon={Wifi}
          color="green"
        />
        <StatCard
          title="Unconfirmed"
          value={unconfirmedCount}
          subtitle="1–2 consecutive missed scans"
          icon={CircleHelp}
          color="yellow"
        />
        <StatCard
          title="Offline"
          value={offlineCount}
          subtitle="3 or more missed scans"
          icon={XCircle}
          color="red"
        />
      </div>

      {/* SECONDARY STATISTICS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center gap-2 text-slate-400">
            <ShieldCheck size={17} className="text-emerald-400" />
            <span className="text-xs">Trusted Devices</span>
          </div>
          <p className="mt-3 text-2xl font-semibold text-white">
            {trustedCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center gap-2 text-slate-400">
            <Cpu size={17} className="text-cyan-400" />
            <span className="text-xs">Hostname Available</span>
          </div>
          <p className="mt-3 text-2xl font-semibold text-white">
            {knownDevices}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center gap-2 text-slate-400">
            <ShieldAlert size={17} className="text-amber-400" />
            <span className="text-xs">Newly Discovered</span>
          </div>
          <p className="mt-3 text-2xl font-semibold text-white">
            {newCount}
          </p>
        </div>
      </div>

      {/* ERROR */}
      {error && (
        <div className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-medium">Device inventory error</p>
            <p className="mt-1">{error}</p>
            <p className="mt-2 text-xs text-red-300/70">
              Previously saved device history is preserved.
            </p>
          </div>
          <button
            onClick={() => setError("")}
            className="ml-auto text-red-300 hover:text-white"
            title="Dismiss"
          >
            <XCircle size={17} />
          </button>
        </div>
      )}

      {/* INVENTORY */}
      <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-800 p-5 xl:flex-row xl:items-center">
          <div>
            <h2 className="font-semibold text-white">Device Inventory</h2>
            <p className="mt-1 text-xs text-slate-500">
              Devices and history stored in the THREXIS database
            </p>
          </div>

          <div className="relative w-full xl:w-72">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search IP, MAC or hostname..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-500"
            />
          </div>
        </div>

        {/* FILTERS */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 px-5 py-3">
          {FILTERS.map((item) => {
            const active = filter === item.id;

            return (
              <button
                key={item.id}
                onClick={() => setFilter(item.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs transition ${
                  active
                    ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-300"
                    : "border-slate-700 bg-slate-950/50 text-slate-400 hover:border-slate-600 hover:text-white"
                }`}
              >
                {item.label}
                {item.id === "new" && newCount > 0 && (
                  <span className="ml-2 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-amber-300">
                    {newCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Radio size={14} className="text-emerald-400" />
            {devices.length} inventory records
          </div>
          <span className="text-xs text-slate-500">
            {filteredDevices.length} results
          </span>
        </div>

        {/* TABLE */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-left text-sm">
            <thead className="bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-4 font-medium">Device</th>
                <th className="px-5 py-4 font-medium">IP Address</th>
                <th className="px-5 py-4 font-medium">MAC Address</th>
                <th className="px-5 py-4 font-medium">Status</th>
                <th className="px-5 py-4 font-medium">Last Seen</th>
                <th className="px-5 py-4 font-medium">Trust</th>
                <th className="px-5 py-4 font-medium">Details</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-800/80">
              {filteredDevices.map((device) => (
                <tr
                  key={device.device_id}
                  className="transition hover:bg-slate-800/40"
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="rounded-lg border border-slate-700 bg-slate-800 p-2">
                        <DeviceIcon device={device} />
                      </div>
                      <div>
                        <p className="font-medium text-white">
                          {device.hostname || "Unknown Device"}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {getDeviceType(device)}
                        </p>
                        {device.is_local_device && (
                          <span className="mt-1 inline-block text-[10px] text-cyan-400">
                            THIS DEVICE
                          </span>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="px-5 py-4 font-mono text-cyan-300">
                    {device.ip || "—"}
                  </td>

                  <td className="px-5 py-4 font-mono text-xs text-slate-400">
                    {device.mac || "Unavailable"}
                  </td>

                  <td className="px-5 py-4">
                    <div className="flex flex-col items-start gap-1.5">
                      <StatusBadge status={device.status} />
                      {device.is_new && (
                        <span className="text-[10px] text-amber-400">
                          Newly discovered
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-5 py-4 text-xs text-slate-400">
                    {formatTime(device.last_seen)}
                  </td>

                  <td className="px-5 py-4">
                    <button
                      onClick={() => toggleTrust(device)}
                      disabled={device.is_local_device}
                      title={
                        device.is_local_device
                          ? "This is the monitoring computer"
                          : device.trusted
                          ? "Remove trusted status"
                          : "Mark as trusted"
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        device.trusted
                          ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                          : "border-slate-700 bg-slate-950 text-slate-400 hover:border-cyan-500/30 hover:text-cyan-300"
                      }`}
                    >
                      {device.trusted
                        ? <ShieldCheck size={14} />
                        : <Shield size={14} />}
                      {device.trusted ? "Trusted" : "Trust"}
                    </button>
                  </td>

                  <td className="px-5 py-4">
                    <button
                      onClick={() =>
                        setExpandedDevice(
                          expandedDevice === device.device_id
                            ? null
                            : device.device_id
                        )
                      }
                      className="rounded-lg border border-slate-700 bg-slate-950 p-2 text-slate-400 transition hover:border-cyan-500/30 hover:text-cyan-300"
                      title="View device details"
                    >
                      {expandedDevice === device.device_id
                        ? <ChevronUp size={16} />
                        : <ChevronDown size={16} />}
                    </button>
                  </td>
                </tr>
              ))}

              {filteredDevices.map((device) => (
                expandedDevice === device.device_id && (
                  <tr key={`${device.device_id}-details`}>
                    <td
                      colSpan={7}
                      className="border-t border-slate-800 bg-slate-950/60 px-6 py-5"
                    >
                      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
                        <div>
                          <p className="text-xs text-slate-500">FIRST SEEN</p>
                          <p className="mt-2 text-sm text-slate-200">
                            {formatDate(device.first_seen)}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-slate-500">LAST SEEN</p>
                          <p className="mt-2 text-sm text-slate-200">
                            {formatDate(device.last_seen)}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-slate-500">
                            SUCCESSFUL DETECTIONS
                          </p>
                          <p className="mt-2 text-sm text-slate-200">
                            {device.scan_count || 0}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-slate-500">
                            CONSECUTIVE MISSED SCANS
                          </p>
                          <p className="mt-2 text-sm text-slate-200">
                            {device.missed_scans || 0}
                          </p>
                        </div>
                      </div>

                      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-800 pt-4">
                        {device.trusted ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                            <CheckCircle2 size={14} />
                            Manually trusted
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                            <Shield size={14} />
                            Not marked as trusted
                          </span>
                        )}

                        {device.status !== "online" && (
                          <span className="text-xs text-amber-400">
                            {device.missed_scans} consecutive missed scans
                          </span>
                        )}

                        {device.is_new && (
                          <button
                            onClick={() => acknowledgeDevice(device)}
                            className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300 hover:bg-amber-500/20"
                          >
                            Mark as reviewed
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              ))}

              {!initialLoading && !loading && filteredDevices.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-14 text-center">
                    <Monitor
                      size={30}
                      className="mx-auto mb-3 text-slate-600"
                    />
                    <p className="text-sm text-slate-300">
                      {devices.length === 0
                        ? "No device history available."
                        : "No matching devices found."}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Try another filter or run a network scan.
                    </p>
                  </td>
                </tr>
              )}

              {initialLoading && (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-500">
                    Loading device inventory...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-2 border-t border-slate-800 px-5 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Showing {filteredDevices.length} of {devices.length} inventory records
          </span>
          <span>
            Offline after 3 consecutive missed successful scans
          </span>
        </div>
      </section>

      {/* RECENT DEVICE EVENTS */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="mb-4 flex items-center gap-2">
          <History size={18} className="text-cyan-400" />
          <h2 className="font-semibold text-white">Recent Device Events</h2>
          <span className="ml-auto text-xs text-slate-500">
            Latest {events.length} events
          </span>
        </div>

        {events.length === 0 ? (
          <p className="py-5 text-center text-sm text-slate-500">
            No device events recorded yet.
          </p>
        ) : (
          <div className="max-h-72 space-y-3 overflow-y-auto">
            {events.map((event) => (
              <div
                key={event.id}
                className="flex items-start gap-3 border-b border-slate-800/70 pb-3 last:border-0"
              >
                <div className="mt-0.5 rounded-lg bg-cyan-500/10 p-2">
                  <History size={14} className="text-cyan-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-200">
                    {event.message}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {event.ip || "Unknown IP"} · {formatDate(event.created_at)}
                  </p>
                </div>
                <span className="shrink-0 text-[10px] text-slate-500">
                  {event.event_type.replaceAll("_", " ")}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SECURITY INFORMATION */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck
            size={18}
            className="mt-0.5 shrink-0 text-cyan-400"
          />
          <div>
            <p className="text-sm font-medium text-slate-200">
              Device security information
            </p>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Trusted status is a manual label, not a security verification.
              An unknown hostname does not mean a device is malicious.
              Device inventory, trust settings and discovery events are stored
              in the local THREXIS SQLite database. A device becomes unconfirmed
              after one missed scan and offline after three consecutive
              successful scans without a response. Only devices on the
              currently scanned subnet are evaluated for missed scans.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Devices;
