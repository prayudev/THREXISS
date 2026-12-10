
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  RefreshCw,
  Search,
  Wifi,
  Monitor,
  Network,
  ArrowDownToLine,
  ArrowUpFromLine,
  Server,
} from "lucide-react";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const API_URL = "http://127.0.0.1:5000";

function LiveNetwork() {
  const [network, setNetwork] = useState(null);
  const [history, setHistory] = useState([]);
  const [networkOnline, setNetworkOnline] = useState(false);

  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("--");

  const [search, setSearch] = useState("");
  const [protocol, setProtocol] = useState("ALL");
  const [status, setStatus] = useState("ALL");

   // Live packet capture state
  const [packetData, setPacketData] = useState(null);
  const [captureLoading, setCaptureLoading] = useState(false);
  const [packetError, setPacketError] = useState("");

  // Fetch live network connections
  useEffect(() => {
    let active = true;

    const fetchConnections = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/network/connections`
        );

        if (!response.ok) {
          throw new Error("Unable to fetch connections");
        }

        const result = await response.json();

        if (!active) return;

        setConnections(result.connections || []);
        setError("");
        setLastUpdated(new Date().toLocaleTimeString());
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchConnections();

    const interval = setInterval(fetchConnections, 3000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  // Fetch live bandwidth statistics
  useEffect(() => {
    let active = true;

    const fetchStats = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/network/stats`
        );

        if (!response.ok) {
          throw new Error("Network stats unavailable");
        }

        const result = await response.json();
        const stats = result.network;

        if (!active) return;

        setNetwork(stats);
        setNetworkOnline(true);

        setHistory((previous) => [
          ...previous,
          {
            time: stats.timestamp,
            upload: Number(stats.upload_kbps) || 0,
            download: Number(stats.download_kbps) || 0,
          },
        ].slice(-30));
      } catch {
        if (active) setNetworkOnline(false);
      }
    };

    fetchStats();

    const interval = setInterval(fetchStats, 1000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

// Fetch live packet data
useEffect(() => {
  let active = true;

  const fetchPackets = async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/packets/live`
      );

      if (!response.ok) {
        throw new Error("Unable to fetch live packets");
      }

      const result = await response.json();

      if (active && result.status === "success") {
        setPacketData(result.data);
        setPacketError("");
      }
    } catch (err) {
      if (active) setPacketError(err.message);
    }
  };

  fetchPackets();

  const interval = setInterval(fetchPackets, 1000);

  return () => {
    active = false;
    clearInterval(interval);
  };
}, []);

  // Connection statistics
  const established = connections.filter(
    (item) => item.status === "ESTABLISHED"
  ).length;

  const listening = connections.filter(
    (item) => item.status === "LISTEN"
  ).length;

  const tcpCount = connections.filter(
    (item) => item.protocol === "TCP"
  ).length;

  const udpCount = connections.filter(
    (item) => item.protocol === "UDP"
  ).length;

  // Search and filters
  const filteredConnections = useMemo(() => {
    return connections.filter((item) => {
      const searchText = search.toLowerCase();

      const matchesSearch = [
        item.process,
        item.local_ip,
        item.remote_ip,
        item.local_port,
        item.remote_port,
        item.pid,
      ].some((value) =>
        String(value ?? "").toLowerCase().includes(searchText)
      );

      const matchesProtocol =
        protocol === "ALL" || item.protocol === protocol;

      const matchesStatus =
        status === "ALL" || item.status === status;

      return matchesSearch && matchesProtocol && matchesStatus;
    });
  }, [connections, search, protocol, status]);

  // Format network speed
  const formatSpeed = (value) => {
    const speed = Number(value) || 0;

    if (speed >= 1024) {
      return `${(speed / 1024).toFixed(2)} MB/s`;
    }

    return `${speed.toFixed(2)} KB/s`;
  };

  const endpoint = (ip, port) =>
    ip ? `${ip}:${port ?? "-"}` : "—";

  const refreshConnections = async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/network/connections`
      );

      if (!response.ok) {
        throw new Error("Unable to refresh connections");
      }

      const result = await response.json();

      setConnections(result.connections || []);
      setError("");
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
const controlCapture = async (action) => {
  setCaptureLoading(true);

  try {
    const response = await fetch(
      `${API_URL}/api/packets/${action}`,
      { method: "POST" }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Capture operation failed");
    }

    const liveResponse = await fetch(`${API_URL}/api/packets/live`);
    const liveResult = await liveResponse.json();

    setPacketData(liveResult.data);
    setPacketError("");
  } catch (err) {
    setPacketError(err.message);
  } finally {
    setCaptureLoading(false);
  }
};

  return (
    <>
      {/* Page Header */}
      <section className="welcome-row">
        <div>
          <h2>Live Network Monitoring</h2>
          <p>
            Real-time bandwidth and network connection monitoring.
          </p>
        </div>

        <div style={styles.headerActions}>
          <span style={{
            ...styles.statusBadge,
            color: networkOnline ? "#39c98a" : "#ff7777",
          }}>
            <span style={{
              ...styles.statusDot,
              background: networkOnline ? "#39c98a" : "#ff7777",
            }} />
            {networkOnline ? "MONITORING" : "OFFLINE"}
          </span>

          <button
            onClick={refreshConnections}
            style={styles.refreshButton}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </section>

      {/* Bandwidth Statistics */}
      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-heading">
            <span>DOWNLOAD SPEED</span>
            <ArrowDownToLine size={20} className="blue-icon" />
          </div>
          <h2>{formatSpeed(network?.download_kbps)}</h2>
          <p>Incoming network traffic</p>
        </div>

        <div className="stat-card">
          <div className="stat-heading">
            <span>UPLOAD SPEED</span>
            <ArrowUpFromLine size={20} className="purple-icon" />
          </div>
          <h2>{formatSpeed(network?.upload_kbps)}</h2>
          <p>Outgoing network traffic</p>
        </div>

        <div className="stat-card">
          <div className="stat-heading">
            <span>TOTAL DOWNLOADED</span>
            <Activity size={20} className="green-icon" />
          </div>
          <h2>{network?.total_downloaded_mb ?? "--"} MB</h2>
          <p>Since collector started</p>
        </div>

        <div className="stat-card">
          <div className="stat-heading">
            <span>TOTAL UPLOADED</span>
            <Server size={20} className="orange-icon" />
          </div>
          <h2>{network?.total_uploaded_mb ?? "--"} MB</h2>
          <p>Since collector started</p>
        </div>
      </section>

      {/* Live Traffic Graph */}
      <section className="panel" style={{ marginTop: "24px" }}>
        <div className="panel-header">
          <div>
            <h3>Live Network Traffic</h3>
            <p>Upload and download bandwidth over time</p>
          </div>

          <div className="chart-legend">
            <span>
              <i className="legend-blue" />
              Download
            </span>
            <span>
              <i className="legend-purple" />
              Upload
            </span>
          </div>
        </div>

        <div style={styles.chartContainer}>
          {history.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history}>
                <defs>
                  <linearGradient
                    id="liveDownloadGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor="#21a9f5"
                      stopOpacity={0.3}
                    />
                    <stop
                      offset="100%"
                      stopColor="#21a9f5"
                      stopOpacity={0}
                    />
                  </linearGradient>

                  <linearGradient
                    id="liveUploadGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor="#9b7bff"
                      stopOpacity={0.25}
                    />
                    <stop
                      offset="100%"
                      stopColor="#9b7bff"
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  stroke="#252c3a"
                  strokeDasharray="3 3"
                />

                <XAxis
                  dataKey="time"
                  tick={{ fill: "#8490a5", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />

                <YAxis
                  scale="sqrt"
                  domain={[0, "auto"]}
                  tick={{ fill: "#8490a5", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={65}
                />

                <Tooltip
                  contentStyle={{
                    background: "#151d2b",
                    border: "1px solid #303b50",
                    borderRadius: "8px",
                    color: "#fff",
                  }}
                  formatter={(value) => [
                    formatSpeed(value),
                    "Traffic",
                  ]}
                />

                <Area
                  type="monotone"
                  dataKey="download"
                  name="Download"
                  stroke="#21a9f5"
                  fill="url(#liveDownloadGradient)"
                  strokeWidth={2}
                  isAnimationActive={false}
                />

                <Area
                  type="monotone"
                  dataKey="upload"
                  name="Upload"
                  stroke="#9b7bff"
                  fill="url(#liveUploadGradient)"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div style={styles.chartEmpty}>
              {networkOnline
                ? "Collecting network traffic data..."
                : "Waiting for backend connection..."}
            </div>
          )}
        </div>

        <div style={styles.graphFooter}>
          <span>
            <span style={styles.statusDot} />
            Refresh interval: 1 second
          </span>
          <span>
            {networkOnline ? "Network collector active" : "Collector unavailable"}
          </span>
        </div>
      </section>


{/* Live Packet Monitoring */}
<section className="panel" style={{ marginTop: "24px" }}>
  <div className="panel-header">
    <div>
      <h3>Live Packet Monitoring</h3>
      <p>
        Real-time IP packet metadata captured through Wi-Fi
      </p>
    </div>

    <div style={styles.headerActions}>
      <span style={{
        ...styles.statusBadge,
        color: packetData?.capture_running ? "#39c98a" : "#ffb45c"
      }}>
        <span style={{
          ...styles.statusDot,
          background: packetData?.capture_running
            ? "#39c98a"
            : "#ffb45c"
        }} />
        {packetData?.capture_running ? "CAPTURING" : "STOPPED"}
      </span>

      <button
        disabled={captureLoading || packetData?.capture_running}
        onClick={() => controlCapture("start")}
        style={styles.refreshButton}
      >
        Start Capture
      </button>

      <button
        disabled={captureLoading || !packetData?.capture_running}
        onClick={() => controlCapture("stop")}
        style={styles.refreshButton}
      >
        Stop Capture
      </button>
    </div>
  </div>

  {packetError && (
    <p style={styles.error}>{packetError}</p>
  )}

  <section className="stats-grid" style={{ marginTop: "20px" }}>
    {[
      ["TOTAL PACKETS", packetData?.total_packets ?? 0],
      ["TCP PACKETS", packetData?.protocol_counts?.TCP ?? 0],
      ["UDP PACKETS", packetData?.protocol_counts?.UDP ?? 0],
      ["ICMP PACKETS", packetData?.protocol_counts?.ICMP ?? 0]
    ].map(([label, value]) => (
      <div className="stat-card" key={label}>
        <div className="stat-heading">
          <span>{label}</span>
          <Activity size={19} className="blue-icon" />
        </div>
        <h2>{value.toLocaleString()}</h2>
        <p>Captured packet metadata</p>
      </div>
    ))}
  </section>

  <div style={{ ...styles.tableWrapper, marginTop: "20px" }}>
    <table style={styles.table}>
      <thead>
        <tr>
          <th>TIME</th>
          <th>SOURCE IP</th>
          <th>DESTINATION IP</th>
          <th>PROTOCOL</th>
          <th>SOURCE PORT</th>
          <th>DEST. PORT</th>
          <th>SIZE</th>
        </tr>
      </thead>

      <tbody>
        {!packetData?.recent_packets?.length ? (
          <tr>
            <td colSpan="7" style={styles.empty}>
              Waiting for captured packets...
            </td>
          </tr>
        ) : (
          packetData.recent_packets.map((packet, index) => (
            <tr key={`${packet.timestamp}-${index}`}>
              <td style={styles.endpoint}>{packet.timestamp}</td>
              <td style={styles.endpoint}>{packet.source_ip}</td>
              <td style={styles.endpoint}>{packet.destination_ip}</td>
              <td>{packet.protocol}</td>
              <td style={styles.endpoint}>{packet.source_port ?? "—"}</td>
              <td style={styles.endpoint}>{packet.destination_port ?? "—"}</td>
              <td style={styles.endpoint}>{packet.packet_size} B</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  </div>

  <div style={styles.footer}>
    <span>Interface: {packetData?.interface ?? "—"}</span>
    <span>Showing latest {packetData?.recent_packets?.length ?? 0} packets</span>
  </div>
</section>


      {/* Connection Statistics */}
      <section className="stats-grid" style={{ marginTop: "24px" }}>
        <div className="stat-card">
          <div className="stat-heading">
            <span>TOTAL CONNECTIONS</span>
            <Network size={20} className="blue-icon" />
          </div>
          <h2>{connections.length}</h2>
          <p>Collected connection entries</p>
        </div>

        <div className="stat-card">
          <div className="stat-heading">
            <span>ESTABLISHED</span>
            <Activity size={20} className="green-icon" />
          </div>
          <h2>{established}</h2>
          <p>Established TCP connections</p>
        </div>

        <div className="stat-card">
          <div className="stat-heading">
            <span>LISTENING</span>
            <Wifi size={20} className="purple-icon" />
          </div>
          <h2>{listening}</h2>
          <p>Listening TCP sockets</p>
        </div>

        <div className="stat-card">
          <div className="stat-heading">
            <span>TCP / UDP</span>
            <Monitor size={20} className="orange-icon" />
          </div>
          <h2>{tcpCount} / {udpCount}</h2>
          <p>Protocol entries</p>
        </div>
      </section>

      {/* Connection Table */}
      <section className="panel" style={{ marginTop: "24px" }}>
        <div className="panel-header">
          <div>
            <h3>Live Connection Activity</h3>
            <p>
              Processes and local/remote endpoints observed by Windows
            </p>
          </div>

          <span style={styles.liveBadge}>
            <span className="live-dot" />
            LIVE
          </span>
        </div>

        <div style={styles.filters}>
          <div style={styles.searchBox}>
            <Search size={17} color="#8490a5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search process, IP, port or PID..."
              style={styles.searchInput}
            />
          </div>

          <select
            value={protocol}
            onChange={(e) => setProtocol(e.target.value)}
            style={styles.select}
          >
            <option value="ALL">All Protocols</option>
            <option value="TCP">TCP</option>
            <option value="UDP">UDP</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            style={styles.select}
          >
            <option value="ALL">All States</option>
            <option value="ESTABLISHED">Established</option>
            <option value="LISTEN">Listening</option>
            <option value="TIME_WAIT">Time Wait</option>
            <option value="CLOSE_WAIT">Close Wait</option>
          </select>
        </div>

        {error && (
          <p style={styles.error}>
            {error}. Check whether the THREXIS backend is running.
          </p>
        )}

        <div style={styles.tableWrapper}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th>PROCESS</th>
                <th>PROTOCOL</th>
                <th>LOCAL ENDPOINT</th>
                <th>REMOTE ENDPOINT</th>
                <th>STATE</th>
                <th>PID</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="6" style={styles.empty}>
                    Loading network connections...
                  </td>
                </tr>
              ) : filteredConnections.length === 0 ? (
                <tr>
                  <td colSpan="6" style={styles.empty}>
                    No matching connections found.
                  </td>
                </tr>
              ) : (
                filteredConnections.map((item, index) => (
                  <tr
                    key={`${item.pid}-${item.local_port}-${item.remote_port}-${index}`}
                  >
                    <td style={styles.process}>
                      {item.process || "Unknown"}
                    </td>

                    <td>
                      <span style={styles.protocol(item.protocol)}>
                        {item.protocol}
                      </span>
                    </td>

                    <td style={styles.endpoint}>
                      {endpoint(item.local_ip, item.local_port)}
                    </td>

                    <td style={styles.endpoint}>
                      {endpoint(item.remote_ip, item.remote_port)}
                    </td>

                    <td>
                      <span style={styles.state(item.status)}>
                        {item.status || "NONE"}
                      </span>
                    </td>

                    <td style={styles.pid}>
                      {item.pid ?? "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div style={styles.footer}>
          <span>
            Showing {filteredConnections.length} of {connections.length} entries
          </span>
          <span>Last updated: {lastUpdated}</span>
        </div>
      </section>
    </>
  );
}

const styles = {
  headerActions: {
    display: "flex",
    alignItems: "center",
    gap: "18px",
    flexWrap: "wrap",
  },

  statusBadge: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "11px",
    fontWeight: 700,
  },

  statusDot: {
    display: "inline-block",
    width: "9px",
    height: "9px",
    borderRadius: "50%",
    background: "#39c98a",
  },

  refreshButton: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "10px 15px",
    borderRadius: "8px",
    border: "1px solid #303b50",
    background: "#182234",
    color: "#dce7f5",
    cursor: "pointer",
  },

  chartContainer: {
    width: "100%",
    height: "300px",
    marginTop: "20px",
  },

  chartEmpty: {
    height: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#8490a5",
    fontSize: "13px",
  },

  graphFooter: {
    display: "flex",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "10px",
    marginTop: "10px",
    color: "#8490a5",
    fontSize: "11px",
  },

  liveBadge: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    color: "#39c98a",
    fontSize: "11px",
    fontWeight: 700,
  },

  filters: {
    display: "flex",
    gap: "12px",
    flexWrap: "wrap",
    margin: "20px 0",
  },

  searchBox: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    flex: "1 1 260px",
    minWidth: "200px",
    padding: "0 12px",
    background: "#111a29",
    border: "1px solid #303b50",
    borderRadius: "8px",
  },

  searchInput: {
    width: "100%",
    padding: "11px 0",
    background: "transparent",
    border: "none",
    outline: "none",
    color: "#e5edf7",
    fontSize: "12px",
  },

  select: {
    padding: "10px 12px",
    background: "#111a29",
    border: "1px solid #303b50",
    borderRadius: "8px",
    color: "#dce7f5",
    outline: "none",
  },

  tableWrapper: {
    width: "100%",
    overflowX: "auto",
  },

  table: {
    width: "100%",
    minWidth: "850px",
    borderCollapse: "collapse",
    textAlign: "left",
    fontSize: "12px",
  },

  process: {
    color: "#e3ebf7",
    fontWeight: 600,
    padding: "14px 12px",
  },

  endpoint: {
    color: "#a9b7ca",
    padding: "14px 12px",
    fontFamily: "monospace",
    whiteSpace: "nowrap",
  },

  pid: {
    color: "#8490a5",
    padding: "14px 12px",
  },

  protocol: (value) => ({
    color: value === "TCP" ? "#55baff" : "#b69aff",
    background: value === "TCP" ? "#17324a" : "#2a2345",
    padding: "4px 8px",
    borderRadius: "5px",
    fontSize: "10px",
    fontWeight: 700,
  }),

  state: (value) => ({
    color:
      value === "ESTABLISHED"
        ? "#39c98a"
        : value === "LISTEN"
        ? "#55baff"
        : "#a9b7ca",
    background:
      value === "ESTABLISHED"
        ? "#15372e"
        : value === "LISTEN"
        ? "#17324a"
        : "#252d3b",
    padding: "4px 8px",
    borderRadius: "5px",
    fontSize: "10px",
    fontWeight: 600,
  }),

  empty: {
    textAlign: "center",
    padding: "35px",
    color: "#8490a5",
  },

  error: {
    color: "#ff7777",
    fontSize: "12px",
    marginBottom: "15px",
  },

  footer: {
    display: "flex",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "10px",
    padding: "16px 4px 0",
    color: "#8490a5",
    fontSize: "11px",
  },
};

export default LiveNetwork;
