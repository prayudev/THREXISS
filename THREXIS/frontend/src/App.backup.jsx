
import { useEffect, useState } from "react";
import {
  Activity,
  Shield,
  Network,
  ArrowDownToLine,
  ArrowUpFromLine,
  Server,
  Wifi,
  ShieldAlert,
  LayoutDashboard,
  Monitor,
  Bell,
  Settings,
  RefreshCw,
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

import "./App.css";

const API_URL = "http://127.0.0.1:5000";

function App() {
  const [network, setNetwork] = useState(null);
  const [history, setHistory] = useState([]);
  const [online, setOnline] = useState(false);
  const [lastUpdated, setLastUpdated] = useState("--");

  useEffect(() => {
    let active = true;

    const fetchNetwork = async () => {
      try {
        const response = await fetch(`${API_URL}/api/network/stats`);

        if (!response.ok) {
          throw new Error("Backend unavailable");
        }

        const result = await response.json();
        const stats = result.network;

        if (!active) return;

        setNetwork(stats);
        setOnline(true);
        setLastUpdated(stats.timestamp);

        setHistory((previous) => [
          ...previous,
          {
            time: stats.timestamp,
            upload: stats.upload_kbps,
            download: stats.download_kbps,
          },
        ].slice(-30));

      } catch (error) {
        if (active) setOnline(false);
      }
    };

    fetchNetwork();
    const interval = setInterval(fetchNetwork, 1000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const formatSpeed = (value) =>
    `${Number(value || 0).toFixed(2)} KB/s`;

  return (
    <div className="app-shell">

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Shield size={25} />
          </div>
          <div>
            <h2>THREXIS</h2>
            <span>NETWORK SECURITY</span>
          </div>
        </div>

        <div className="nav-label">MAIN MENU</div>

        <nav>
          <div className="nav-item active">
            <LayoutDashboard size={19} />
            Overview
          </div>

          <div className="nav-item">
            <Activity size={19} />
            Live Network
          </div>

          <div className="nav-item">
            <Monitor size={19} />
            Devices
          </div>

          <div className="nav-item">
            <ShieldAlert size={19} />
            Threat Detection
          </div>

          <div className="nav-item">
            <Bell size={19} />
            Security Alerts
          </div>

          <div className="nav-item">
            <Network size={19} />
            AI Analysis
          </div>
        </nav>

        <div className="sidebar-bottom">
          <div className="nav-item">
            <Settings size={19} />
            Settings
          </div>

          <div className="system-card">
            <span className="system-dot"></span>
            <div>
              <strong>THREXIS Engine</strong>
              <small>{online ? "Backend connected" : "Connecting..."}</small>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-content">

        <header className="topbar">
          <div>
            <div className="breadcrumb">THREXIS / Overview</div>
            <h1>Security Overview</h1>
            <p>Real-time network monitoring and threat intelligence</p>
          </div>

          <div className="topbar-right">
            <div className={`connection ${online ? "connected" : "disconnected"}`}>
              <span className="status-dot"></span>
              {online ? "System Online" : "Backend Offline"}
            </div>

            <div className="profile-icon">
              <Shield size={20} />
            </div>
          </div>
        </header>

        <section className="welcome-row">
          <div>
            <h2>Network Monitoring</h2>
            <p>Monitoring network activity on this device.</p>
          </div>

          <div className="live-indicator">
            <span className="live-dot"></span>
            LIVE MONITORING
          </div>
        </section>

        <section className="stats-grid">

          <div className="stat-card">
            <div className="stat-heading">
              <span>DOWNLOAD SPEED</span>
              <ArrowDownToLine className="blue-icon" size={21} />
            </div>
            <h2>{formatSpeed(network?.download_kbps)}</h2>
            <p>Current incoming traffic</p>
          </div>

          <div className="stat-card">
            <div className="stat-heading">
              <span>UPLOAD SPEED</span>
              <ArrowUpFromLine className="purple-icon" size={21} />
            </div>
            <h2>{formatSpeed(network?.upload_kbps)}</h2>
            <p>Current outgoing traffic</p>
          </div>

          <div className="stat-card">
            <div className="stat-heading">
              <span>TOTAL DOWNLOADED</span>
              <Activity className="green-icon" size={21} />
            </div>
            <h2>{network?.total_downloaded_mb ?? "--"} MB</h2>
            <p>Since network counter started</p>
          </div>

          <div className="stat-card">
            <div className="stat-heading">
              <span>TOTAL UPLOADED</span>
              <Server className="orange-icon" size={21} />
            </div>
            <h2>{network?.total_uploaded_mb ?? "--"} MB</h2>
            <p>Since network counter started</p>
          </div>

        </section>

        <section className="content-grid">

          <div className="panel traffic-panel">
            <div className="panel-header">
              <div>
                <h3>Network Traffic</h3>
                <p>Live upload and download activity</p>
              </div>

              <div className="chart-legend">
                <span><i className="legend-blue"></i> Download</span>
                <span><i className="legend-purple"></i> Upload</span>
              </div>
            </div>

            <div className="chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={history}>
                  <defs>
                    <linearGradient id="downloadGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#21a9f5" stopOpacity={0.30} />
                      <stop offset="100%" stopColor="#21a9f5" stopOpacity={0} />
                    </linearGradient>

                    <linearGradient id="uploadGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#9b7bff" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="#9b7bff" stopOpacity={0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid stroke="#252c3a" strokeDasharray="3 3" />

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
  allowDataOverflow={false}
/>

                  <Tooltip
                    contentStyle={{
                      background: "#151d2b",
                      border: "1px solid #303b50",
                      borderRadius: "8px",
                      color: "#fff",
                    }}
                  />

                  <Area
                    type="monotone"
                    dataKey="download"
                    name="Download KB/s"
                    stroke="#21a9f5"
                    fill="url(#downloadGradient)"
                    strokeWidth={2}
                    isAnimationActive={false}
                  />

                  <Area
                    type="monotone"
                    dataKey="upload"
                    name="Upload KB/s"
                    stroke="#9b7bff"
                    fill="url(#uploadGradient)"
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="panel system-panel">
            <div className="panel-header">
              <div>
                <h3>System Status</h3>
                <p>Monitoring engine health</p>
              </div>
              <Wifi size={21} className="blue-icon" />
            </div>

            <div className="status-row">
              <span>Backend API</span>
              <strong className={online ? "text-green" : "text-red"}>
                {online ? "Online" : "Offline"}
              </strong>
            </div>

            <div className="status-row">
              <span>Network Collector</span>
              <strong className={online ? "text-green" : "text-red"}>
                {online ? "Active" : "Unavailable"}
              </strong>
            </div>

            <div className="status-row">
              <span>AI Detection</span>
              <strong className="text-muted">Not connected</strong>
            </div>

            <div className="status-row">
              <span>Last Updated</span>
              <strong>{lastUpdated}</strong>
            </div>

            <div className="system-note">
              <Activity size={18} />
              <span>
                Live bandwidth collection is running when the backend is connected.
              </span>
            </div>
          </div>

        </section>

        <footer className="footer">
          <span>THREXIS · AI-Powered Network Intrusion Detection</span>
          <span>Live data refresh: 1 second</span>
        </footer>

      </main>
    </div>
  );
}

export default App;
