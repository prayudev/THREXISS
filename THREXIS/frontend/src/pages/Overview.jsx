
import { useEffect, useState } from "react";
import {
  Activity,
  Wifi,
  ArrowDownToLine,
  ArrowUpFromLine,
  Server,
  ShieldCheck,
  ShieldAlert,
  Network,
  Radio,
  RefreshCw,
  Clock3,
  BrainCircuit,
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  Zap,
  Globe,
  TrendingUp,
  Package,
  Workflow,
} from "lucide-react";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from "recharts";

const API_URL = "http://127.0.0.1:5000";
const REFRESH_INTERVAL = 2000;

const COLORS = {
  blue: "#38bdf8",
  purple: "#a78bfa",
  green: "#34d399",
  red: "#fb7185",
  orange: "#fb923c",
  yellow: "#fbbf24",
};

function getNestedValue(data, keys, fallback = undefined) {
  if (!data || typeof data !== "object") return fallback;

  for (const key of keys) {
    if (data[key] !== undefined && data[key] !== null) {
      return data[key];
    }
  }

  return fallback;
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

function formatSpeed(value) {
  return `${Number(value || 0).toFixed(2)} KB/s`;
}

function formatTime(value) {
  if (!value) return "--";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatDate(value) {
  if (!value) return "--";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString();
}

function getRiskColor(level) {
  const risk = String(level || "").toUpperCase();

  if (risk === "HIGH") return "text-rose-400";
  if (risk === "MEDIUM") return "text-orange-400";
  if (risk === "NORMAL" || risk === "LOW") return "text-emerald-400";

  return "text-slate-400";
}

function getRiskBadge(level) {
  const risk = String(level || "").toUpperCase();

  if (risk === "HIGH") {
    return "border-rose-500/20 bg-rose-500/10 text-rose-400";
  }

  if (risk === "MEDIUM") {
    return "border-orange-500/20 bg-orange-500/10 text-orange-400";
  }

  if (risk === "NORMAL" || risk === "LOW") {
    return "border-emerald-500/20 bg-emerald-500/10 text-emerald-400";
  }

  return "border-slate-700 bg-slate-800 text-slate-400";
}

function Panel({ children, className = "" }) {
  return (
    <section
      className={`rounded-xl border border-slate-800 bg-[#111c2e] p-4 sm:p-5 ${className}`}
    >
      {children}
    </section>
  );
}

function PanelHeader({ title, subtitle, icon: Icon, right }) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {Icon && (
          <div className="rounded-lg border border-slate-700 bg-slate-800/70 p-2">
            <Icon size={17} className="text-blue-400" />
          </div>
        )}

        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
      </div>

      {right}
    </div>
  );
}

function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color = "blue",
  loading = false,
}) {
  const colorClasses = {
    blue: "text-sky-400 bg-sky-400/10 border-sky-400/20",
    purple: "text-purple-400 bg-purple-400/10 border-purple-400/20",
    green: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20",
    red: "text-rose-400 bg-rose-400/10 border-rose-400/20",
    orange: "text-orange-400 bg-orange-400/10 border-orange-400/20",
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#111c2e] p-4 transition hover:border-slate-700">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:text-xs">
            {title}
          </p>

          <p className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {loading ? "--" : value}
          </p>

          <p className="mt-2 truncate text-[11px] text-slate-500">
            {subtitle}
          </p>
        </div>

        <div className={`rounded-lg border p-2.5 ${colorClasses[color]}`}>
          <Icon size={19} />
        </div>
      </div>
    </div>
  );
}

function StatusItem({ label, value, status = "neutral" }) {
  const statusClasses = {
    success: "text-emerald-400",
    danger: "text-rose-400",
    warning: "text-orange-400",
    neutral: "text-slate-300",
  };

  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 py-3 last:border-0">
      <span className="text-xs text-slate-400">{label}</span>
      <span
        className={`flex items-center gap-1.5 text-xs font-semibold ${statusClasses[status]}`}
      >
        <CircleDot size={10} />
        {value}
      </span>
    </div>
  );
}

function Overview() {
  const [network, setNetwork] = useState(null);
  const [packetData, setPacketData] = useState(null);
  const [flowStats, setFlowStats] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [health, setHealth] = useState(null);

  const [trafficHistory, setTrafficHistory] = useState([]);
  const [flowHistory, setFlowHistory] = useState([]);

  const [apiOnline, setApiOnline] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let fetching = false;

    const fetchDashboard = async () => {
      if (fetching) return;
      fetching = true;

      try {
        const endpoints = [
          `${API_URL}/api/network/stats`,
          `${API_URL}/api/packets/live`,
          `${API_URL}/api/threat-detection/stats`,
          `${API_URL}/api/security-alerts`,
          `${API_URL}/api/health`,
        ];

        const results = await Promise.allSettled(
          endpoints.map((url) =>
            fetch(url).then((response) => {
              if (!response.ok) {
                throw new Error(`Request failed: ${response.status}`);
              }
              return response.json();
            })
          )
        );

        if (!active) return;

        const getResult = (index) =>
          results[index].status === "fulfilled"
            ? results[index].value
            : null;

        const networkResult = getResult(0);
        const packetResult = getResult(1);
        const flowResult = getResult(2);
        const alertResult = getResult(3);
        const healthResult = getResult(4);

        const connected = Boolean(networkResult || healthResult);

        setApiOnline(connected);

        if (networkResult) {
          const stats =
            networkResult.network ||
            networkResult.data?.network ||
            networkResult.data ||
            networkResult;

          setNetwork(stats);
        }

        if (packetResult) {
          setPacketData(packetResult.data || packetResult);
        }

        if (flowResult) {
          setFlowStats(flowResult.data || flowResult);
        }

        if (healthResult) {
          setHealth(healthResult);
        }

        if (alertResult) {
          const alertList = Array.isArray(alertResult)
            ? alertResult
            : alertResult.alerts ||
              alertResult.events ||
              alertResult.data?.alerts ||
              alertResult.data?.events ||
              [];

          setAlerts(Array.isArray(alertList) ? alertList.slice(0, 8) : []);
        }

        const currentNetwork =
          networkResult?.network ||
          networkResult?.data?.network ||
          networkResult?.data ||
          networkResult ||
          {};

        const currentPackets =
          packetResult?.data || packetResult || {};

        const currentFlows =
          flowResult?.data || flowResult || {};

        const now = new Date();

        const packetCount = Number(
          getNestedValue(currentPackets, ["total_packets"], 0)
        );

        const download = Number(
          getNestedValue(currentNetwork, ["download_kbps"], 0)
        );

        const upload = Number(
          getNestedValue(currentNetwork, ["upload_kbps"], 0)
        );

        const processed = Number(
          getNestedValue(currentFlows, ["processed_flows"], 0)
        );

        if (networkResult || packetResult) {
          setTrafficHistory((previous) =>
            [
              ...previous,
              {
                time: formatTime(now),
                packets: packetCount,
                download,
                upload,
              },
            ].slice(-30)
          );
        }

        if (flowResult) {
          setFlowHistory((previous) =>
            [
              ...previous,
              {
                time: formatTime(now),
                flows: processed,
              },
            ].slice(-30)
          );
        }

        setLastUpdated(now);
      } catch (error) {
        if (active) {
          console.error("THREXIS Overview error:", error);
          setApiOnline(false);
        }
      } finally {
        fetching = false;

        if (active) {
          setLoading(false);
        }
      }
    };

    fetchDashboard();

    const interval = setInterval(fetchDashboard, REFRESH_INTERVAL);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const packets = Number(packetData?.total_packets || 0);

  const processedFlows = Number(flowStats?.processed_flows || 0);
  const maliciousFlows = Number(flowStats?.malicious_flows || 0);
  const benignFlows = Number(flowStats?.benign_flows || 0);

  const highRisk = Number(flowStats?.high_risk_flows || 0);
  const mediumRisk = Number(flowStats?.medium_risk_flows || 0);
  const normalRisk = Number(flowStats?.low_risk_flows || 0);

  const detectionErrors = Number(flowStats?.detection_errors || 0);

  const totalDownloaded = Number(network?.total_downloaded_mb || 0);
  const totalUploaded = Number(network?.total_uploaded_mb || 0);

  const downloadSpeed = Number(network?.download_kbps || 0);
  const uploadSpeed = Number(network?.upload_kbps || 0);

  const threatData = [
    { name: "High", value: highRisk, color: COLORS.red },
    { name: "Medium", value: mediumRisk, color: COLORS.orange },
    { name: "Normal", value: normalRisk, color: COLORS.green },
  ];

  const hasThreatData = threatData.some((item) => item.value > 0);

  const modelStatus =
    health?.model_status ||
    health?.model ||
    (health?.status === "success" ? "API responding" : "Unknown");

  const packetMonitorStatus =
    health?.packet_monitor || "Status unavailable";

  const interfaceName =
    network?.interface ||
    network?.interface_name ||
    "Wi-Fi";

   

  const packetList = Array.isArray(packetData?.packets)
  ? packetData.packets
  : [];

const isPrivateIP = (ip) => {
  if (typeof ip !== "string") return false;

  return (
    /^10\./.test(ip) ||
    /^192\.168\./.test(ip) ||
    /^172\.(1[6-9]|2[0-9]|3[01])\./.test(ip)
  );
};

const localIP =
  network?.local_ip ||
  packetData?.local_ip ||
  health?.local_ip ||
  network?.ip ||
  "--";

  const captureStatus =
    packetData?.monitoring ??
    packetData?.is_running ??
    packetData?.capture_running ??
    null;

  const captureLabel =
    captureStatus === true
      ? "Capturing"
      : captureStatus === false
        ? "Stopped"
        : "Endpoint connected";

  const captureColor =
    captureStatus === true
      ? "text-emerald-400"
      : captureStatus === false
        ? "text-rose-400"
        : "text-sky-400";

  return (
    <div className="min-h-screen space-y-5 bg-[#0b1220] p-4 text-slate-200 sm:p-6 lg:p-8">

      {/* HEADER */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-blue-400">
            <ShieldCheck size={15} />
            THREXIS SECURITY CENTER
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Security Overview
          </h1>

          <p className="mt-1.5 text-xs text-slate-500 sm:text-sm">
            Real-time network monitoring and threat intelligence dashboard.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#111c2e] px-3 py-2">
            <span
              className={`h-2 w-2 rounded-full ${
                apiOnline ? "animate-pulse bg-emerald-400" : "bg-rose-400"
              }`}
            />
            <span className="text-xs font-medium text-slate-300">
              {apiOnline ? "Backend Connected" : "Backend Offline"}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <RefreshCw size={13} />
            Refresh: 2 sec
          </div>
        </div>
      </section>

      {/* TOP METRICS */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Total Packets Captured"
          value={formatNumber(packets)}
          subtitle="Packets reported by live capture endpoint"
          icon={Package}
          color="blue"
          loading={loading && !packetData}
        />

        <MetricCard
          title="Processed Flows"
          value={formatNumber(processedFlows)}
          subtitle="Flows classified by the AI engine"
          icon={Workflow}
          color="purple"
          loading={loading && !flowStats}
        />

        <MetricCard
          title="Malicious Flows"
          value={formatNumber(maliciousFlows)}
          subtitle="High and medium risk detections"
          icon={ShieldAlert}
          color="red"
          loading={loading && !flowStats}
        />

        <MetricCard
          title="Normal Flows"
          value={formatNumber(benignFlows)}
          subtitle="Flows classified as benign"
          icon={ShieldCheck}
          color="green"
          loading={loading && !flowStats}
        />
      </section>

      {/* BANDWIDTH METRICS */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Download Speed"
          value={formatSpeed(downloadSpeed)}
          subtitle="Current incoming bandwidth"
          icon={ArrowDownToLine}
          color="blue"
        />

        <MetricCard
          title="Upload Speed"
          value={formatSpeed(uploadSpeed)}
          subtitle="Current outgoing bandwidth"
          icon={ArrowUpFromLine}
          color="purple"
        />

        <MetricCard
          title="Total Downloaded"
          value={`${totalDownloaded.toFixed(2)} MB`}
          subtitle="Since network counter started"
          icon={TrendingUp}
          color="green"
        />

        <MetricCard
          title="Total Uploaded"
          value={`${totalUploaded.toFixed(2)} MB`}
          subtitle="Since network counter started"
          icon={Activity}
          color="orange"
        />
      </section>

      {/* TRAFFIC CHART + THREAT DISTRIBUTION */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(280px,0.8fr)]">

        <Panel>
          <PanelHeader
            title="Live Network Traffic"
            subtitle="Packet capture and bandwidth activity over time"
            icon={Activity}
            right={
              <span className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-400">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                LIVE
              </span>
            }
          />

          <div className="mb-3 flex flex-wrap gap-4 text-[11px] text-slate-400">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              Download KB/s
            </span>
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-purple-400" />
              Upload KB/s
            </span>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trafficHistory}>
                <defs>
                  <linearGradient
                    id="overviewDownload"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor={COLORS.blue}
                      stopOpacity={0.3}
                    />
                    <stop
                      offset="100%"
                      stopColor={COLORS.blue}
                      stopOpacity={0}
                    />
                  </linearGradient>

                  <linearGradient
                    id="overviewUpload"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor={COLORS.purple}
                      stopOpacity={0.25}
                    />
                    <stop
                      offset="100%"
                      stopColor={COLORS.purple}
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  stroke="#263246"
                  strokeDasharray="3 3"
                  vertical={false}
                />

                <XAxis
                  dataKey="time"
                  tick={{ fill: "#64748b", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={25}
                />

                <YAxis
                  tick={{ fill: "#64748b", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  width={42}
                />

                <Tooltip
                  contentStyle={{
                    background: "#111c2e",
                    border: "1px solid #334155",
                    borderRadius: "9px",
                    color: "#fff",
                    fontSize: "11px",
                  }}
                />

                <Area
                  type="monotone"
                  dataKey="download"
                  name="Download"
                  stroke={COLORS.blue}
                  fill="url(#overviewDownload)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />

                <Area
                  type="monotone"
                  dataKey="upload"
                  name="Upload"
                  stroke={COLORS.purple}
                  fill="url(#overviewUpload)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-800 pt-3">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500">
                Current Download
              </p>
              <p className="mt-1 text-sm font-semibold text-sky-400">
                {formatSpeed(downloadSpeed)}
              </p>
            </div>

            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500">
                Current Upload
              </p>
              <p className="mt-1 text-sm font-semibold text-purple-400">
                {formatSpeed(uploadSpeed)}
              </p>
            </div>
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="Threat Distribution"
            subtitle="Risk classification of processed flows"
            icon={ShieldAlert}
          />

          <div className="relative h-[190px]">
            {hasThreatData ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={threatData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={78}
                    paddingAngle={4}
                    stroke="none"
                  >
                    {threatData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>

                  <Tooltip
                    contentStyle={{
                      background: "#111c2e",
                      border: "1px solid #334155",
                      borderRadius: "8px",
                      color: "#fff",
                      fontSize: "11px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center">
                <div className="text-center">
                  <ShieldCheck
                    size={30}
                    className="mx-auto text-slate-600"
                  />
                  <p className="mt-2 text-xs text-slate-500">
                    No classified flows yet
                  </p>
                </div>
              </div>
            )}

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <p className="text-2xl font-bold text-white">
                {formatNumber(processedFlows)}
              </p>
              <p className="text-[10px] text-slate-500">Total Flows</p>
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-800 pt-4">
            {threatData.map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-xs text-slate-400">
                    {item.name} Risk
                  </span>
                </div>

                <span className="text-sm font-semibold text-slate-200">
                  {formatNumber(item.value)}
                </span>
              </div>
            ))}
          </div>
        </Panel>
      </section>

      {/* FLOW HISTORY + SYSTEM STATUS */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">

        <Panel>
          <PanelHeader
            title="Flow Processing Activity"
            subtitle="Cumulative AI-processed flow count"
            icon={Workflow}
          />

          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={flowHistory}>
                <defs>
                  <linearGradient
                    id="flowGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor={COLORS.green}
                      stopOpacity={0.3}
                    />
                    <stop
                      offset="100%"
                      stopColor={COLORS.green}
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  stroke="#263246"
                  strokeDasharray="3 3"
                  vertical={false}
                />

                <XAxis
                  dataKey="time"
                  tick={{ fill: "#64748b", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={25}
                />

                <YAxis
                  tick={{ fill: "#64748b", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  width={40}
                  allowDecimals={false}
                />

                <Tooltip
                  contentStyle={{
                    background: "#111c2e",
                    border: "1px solid #334155",
                    borderRadius: "8px",
                    color: "#fff",
                    fontSize: "11px",
                  }}
                />

                <Area
                  type="monotone"
                  dataKey="flows"
                  name="Processed Flows"
                  stroke={COLORS.green}
                  fill="url(#flowGradient)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-3">
            <span className="text-xs text-slate-500">
              Total processed flows
            </span>
            <span className="text-sm font-bold text-emerald-400">
              {formatNumber(processedFlows)}
            </span>
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="System Health"
            subtitle="Backend and monitoring components"
            icon={Server}
          />

          <StatusItem
            label="Flask Backend API"
            value={apiOnline ? "Connected" : "Disconnected"}
            status={apiOnline ? "success" : "danger"}
          />

          <StatusItem
            label="Network Statistics"
            value={network ? "Available" : "Unavailable"}
            status={network ? "success" : "warning"}
          />

          <StatusItem
            label="Packet Monitor API"
            value={
              packetData
                ? packetMonitorStatus
                : "Unavailable"
            }
            status={packetData ? "success" : "warning"}
          />

          <StatusItem
            label="AI Detection Engine"
            value={flowStats ? "Responding" : "Unavailable"}
            status={flowStats ? "success" : "warning"}
          />

          <StatusItem
            label="XGBoost Model"
            value={modelStatus}
            status={health ? "success" : "warning"}
          />

          <div className="mt-4 rounded-lg border border-slate-800 bg-slate-900/60 p-3">
            <div className="flex items-center gap-2">
              <Activity size={15} className="text-blue-400" />
              <span className="text-xs font-medium text-slate-300">
                Latest API Update
              </span>
            </div>

            <p className="mt-2 text-xs text-slate-500">
              {lastUpdated ? lastUpdated.toLocaleTimeString() : "Waiting for data"}
            </p>
          </div>
        </Panel>
      </section>

      {/* NETWORK AND DETECTION DETAILS */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">

        <Panel>
          <PanelHeader
            title="Network Information"
            subtitle="Current monitoring environment"
            icon={Network}
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
              <div className="flex items-center gap-2 text-slate-500">
                <Wifi size={15} />
                <span className="text-[10px] uppercase tracking-wide">
                  Interface
                </span>
              </div>
              <p className="mt-2 truncate text-sm font-semibold text-slate-200">
                {interfaceName}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
              <div className="flex items-center gap-2 text-slate-500">
                <Globe size={15} />
                <span className="text-[10px] uppercase tracking-wide">
                  Local IP
                </span>
              </div>
              <p className="mt-2 truncate font-mono text-sm font-semibold text-sky-400">
                {localIP}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
              <div className="flex items-center gap-2 text-slate-500">
                <Radio size={15} />
                <span className="text-[10px] uppercase tracking-wide">
                  Capture Endpoint
                </span>
              </div>
              <p className={`mt-2 text-sm font-semibold ${captureColor}`}>
                {captureLabel}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
              <div className="flex items-center gap-2 text-slate-500">
                <Package size={15} />
                <span className="text-[10px] uppercase tracking-wide">
                  Packets
                </span>
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-200">
                {formatNumber(packets)}
              </p>
            </div>
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="Detection Summary"
            subtitle="Current AI classification statistics"
            icon={BrainCircuit}
          />

          <div className="space-y-4">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs text-slate-400">
                  High Risk
                </span>
                <span className="text-xs font-semibold text-rose-400">
                  {formatNumber(highRisk)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-rose-400 transition-all"
                  style={{
                    width: `${
                      processedFlows
                        ? (highRisk / processedFlows) * 100
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs text-slate-400">
                  Medium Risk
                </span>
                <span className="text-xs font-semibold text-orange-400">
                  {formatNumber(mediumRisk)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-orange-400 transition-all"
                  style={{
                    width: `${
                      processedFlows
                        ? (mediumRisk / processedFlows) * 100
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs text-slate-400">
                  Normal
                </span>
                <span className="text-xs font-semibold text-emerald-400">
                  {formatNumber(normalRisk)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all"
                  style={{
                    width: `${
                      processedFlows
                        ? (normalRisk / processedFlows) * 100
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-800 pt-4">
            <div>
              <p className="text-[10px] uppercase tracking-wide text-slate-500">
                Detection Errors
              </p>
              <p className="mt-1 text-lg font-bold text-orange-400">
                {formatNumber(detectionErrors)}
              </p>
            </div>

            <div>
              <p className="text-[10px] uppercase tracking-wide text-slate-500">
                Total Classified
              </p>
              <p className="mt-1 text-lg font-bold text-white">
                {formatNumber(processedFlows)}
              </p>
            </div>
          </div>
        </Panel>
      </section>

      {/* RECENT SECURITY EVENTS */}
      <Panel>
        <PanelHeader
          title="Recent Security Events"
          subtitle="Latest events returned by the security alerts API"
          icon={ShieldAlert}
          right={
            <span className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[10px] text-slate-400">
              Latest 8
            </span>
          }
        />

        {alerts.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="pb-3 pr-4 font-medium">Risk</th>
                  <th className="pb-3 pr-4 font-medium">Source</th>
                  <th className="pb-3 pr-4 font-medium">Destination</th>
                  <th className="pb-3 pr-4 font-medium">Prediction</th>
                  <th className="pb-3 font-medium">Time</th>
                </tr>
              </thead>

              <tbody>
                {alerts.map((event, index) => {
                  const risk =
                    event.risk_level ||
                    event.risk ||
                    event.severity ||
                    "UNKNOWN";

                  return (
                    <tr
                      key={event.id || event.flow_id || index}
                      className="border-b border-slate-800/70 last:border-0"
                    >
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded-md border px-2 py-1 text-[10px] font-semibold ${getRiskBadge(
                            risk
                          )}`}
                        >
                          {risk}
                        </span>
                      </td>

                      <td className="max-w-[150px] truncate py-3 pr-4 font-mono text-xs text-slate-300">
                        {event.source || event.source_ip || "--"}
                      </td>

                      <td className="max-w-[150px] truncate py-3 pr-4 font-mono text-xs text-slate-300">
                        {event.destination ||
                          event.destination_ip ||
                          "--"}
                      </td>

                      <td className="py-3 pr-4 text-xs text-slate-300">
                        {event.prediction || event.label || "MALICIOUS"}
                      </td>

                      <td className="whitespace-nowrap py-3 text-xs text-slate-500">
                        {formatDate(
                          event.timestamp ||
                            event.time ||
                            event.created_at
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 bg-slate-900/30 px-4 py-9 text-center">
            <CheckCircle2 size={27} className="text-emerald-400" />
            <p className="mt-3 text-sm font-medium text-slate-300">
              No security events available
            </p>
            <p className="mt-1 text-xs text-slate-500">
              New detected threats will appear here when returned by the backend.
            </p>
          </div>
        )}
      </Panel>

      {/* FOOTER */}
      <footer className="flex flex-col justify-between gap-2 border-t border-slate-800 pt-4 text-[10px] text-slate-600 sm:flex-row sm:items-center">
        <span>
          THREXIS · AI-Powered Network Intrusion Detection & Anomaly Analysis
        </span>

        <span className="flex items-center gap-2">
          <Clock3 size={12} />
          Last updated: {lastUpdated ? lastUpdated.toLocaleTimeString() : "--"}
        </span>
      </footer>
    </div>
  );
}

export default Overview;
