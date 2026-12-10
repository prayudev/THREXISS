
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  BrainCircuit,
  Network,
  Search,
  ChevronLeft,
  ChevronRight,
  Clock,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Radio,
  Layers3,
  Timer,
} from "lucide-react";

const API = "http://127.0.0.1:5000";
const PAGE_SIZE = 10;

function ThreatDetection() {
  const [stats, setStats] = useState({
    processed_flows: 0,
    malicious_flows: 0,
    benign_flows: 0,
    detection_errors: 0,
    high_risk_flows: 0,
    medium_risk_flows: 0,
    low_risk_flows: 0,
  });

  const [networkStats, setNetworkStats] = useState({
    total_packets: 0,
    tcp_packets: 0,
    udp_packets: 0,
    other_packets: 0,
    total_flows: 0,
    active_flows: 0,
    completed_flow_count: 0,
    timeout_completed_flows: 0,
    packet_limit_completed_flows: 0,
    tcp_close_completed_flows: 0,
  });

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [connected, setConnected] = useState(false);
  const [captureRunning, setCaptureRunning] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("latest");
  const [page, setPage] = useState(1);
  const [expandedFlow, setExpandedFlow] = useState(null);

  const fetchDetectionData = async (manual = false) => {
    if (manual) setRefreshing(true);

    try {
      const [statsResponse, eventsResponse, liveResponse] =
        await Promise.all([
          fetch(`${API}/api/threat-detection/stats`),
          fetch(`${API}/api/threat-detection`),
          fetch(`${API}/api/packets/live`),
        ]);

      if (
        !statsResponse.ok ||
        !eventsResponse.ok ||
        !liveResponse.ok
      ) {
        throw new Error("API request failed");
      }

      const [statsData, eventsData, liveData] = await Promise.all([
        statsResponse.json(),
        eventsResponse.json(),
        liveResponse.json(),
      ]);

      const receivedStats = statsData.stats || statsData;
      const receivedEvents = eventsData.events || [];

      const live = liveData.data || {};
      const flowStats = live.flow_stats || {};
      const protocols = live.protocol_counts || {};

      setStats({
        processed_flows: receivedStats.processed_flows ?? 0,
        malicious_flows: receivedStats.malicious_flows ?? 0,
        benign_flows: receivedStats.benign_flows ?? 0,
        detection_errors: receivedStats.detection_errors ?? 0,
        high_risk_flows: receivedStats.high_risk_flows ?? 0,
        medium_risk_flows: receivedStats.medium_risk_flows ?? 0,
        low_risk_flows: receivedStats.low_risk_flows ?? 0,
      });

      setNetworkStats({
        total_packets: live.total_packets ?? 0,
        tcp_packets: protocols.TCP ?? 0,
        udp_packets: protocols.UDP ?? 0,
        other_packets: protocols.OTHER ?? 0,
        total_flows: flowStats.total_flows ?? 0,
        active_flows: flowStats.active_flows ?? 0,
        completed_flow_count:
          flowStats.completed_flow_count ?? 0,
        timeout_completed_flows:
          flowStats.timeout_completed_flows ?? 0,
        packet_limit_completed_flows:
          flowStats.packet_limit_completed_flows ?? 0,
        tcp_close_completed_flows:
          flowStats.tcp_close_completed_flows ?? 0,
      });

      setEvents(receivedEvents);
      setCaptureRunning(Boolean(live.capture_running));
      setConnected(true);
      setLastUpdated(new Date());
    } catch (error) {
      console.error("Threat Detection API:", error);
      setConnected(false);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDetectionData();

    const interval = setInterval(
      () => fetchDetectionData(),
      3000
    );

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    setPage(1);
  }, [search, filter, sortBy]);

  const formatTime = (value) => {
    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleTimeString();
  };

  const filteredEvents = useMemo(() => {
    let result = [...events];

    if (filter !== "ALL") {
      result = result.filter(
        (event) => event.prediction === filter
      );
    }

    if (search.trim()) {
      const query = search.toLowerCase();

      result = result.filter((event) => {
        const source = `${event.source?.[0] || ""}:${event.source?.[1] || ""}`;
        const destination = `${event.destination?.[0] || ""}:${event.destination?.[1] || ""}`;

        return (
          source.toLowerCase().includes(query) ||
          destination.toLowerCase().includes(query) ||
          (event.flow_id || "").toLowerCase().includes(query) ||
          (event.prediction || "").toLowerCase().includes(query)
        );
      });
    }

    if (sortBy === "highest") {
      result.sort(
        (a, b) =>
          (b.attack_probability || 0) -
          (a.attack_probability || 0)
      );
    } else if (sortBy === "lowest") {
      result.sort(
        (a, b) =>
          (a.attack_probability || 0) -
          (b.attack_probability || 0)
      );
    } else {
      result.sort(
        (a, b) =>
          new Date(b.timestamp).getTime() -
          new Date(a.timestamp).getTime()
      );
    }

    return result;
  }, [events, filter, search, sortBy]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredEvents.length / PAGE_SIZE)
  );

  const currentEvents = filteredEvents.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  const maliciousEvents = currentEvents.filter(
    (event) => event.prediction === "MALICIOUS"
  );

  const benignEvents = currentEvents.filter(
    (event) => event.prediction === "BENIGN"
  );

  const StatCard = ({
    label,
    value,
    icon: Icon,
    color,
    detail,
  }) => (
    <div className="td-stat-card">
      <div className="td-stat-top">
        <span>{label}</span>
        <Icon size={19} color={color} />
      </div>

      <h2>
        {loading ? "—" : (value ?? 0).toLocaleString()}
      </h2>

      <p>{detail}</p>
    </div>
  );

  const renderEvent = (event, index) => {
    const malicious = event.prediction === "MALICIOUS";
    const eventKey = `${event.flow_id}-${index}`;
    const expanded = expandedFlow === eventKey;

    return (
      <article
        className={`td-event-row ${
          malicious ? "malicious-row" : "benign-row"
        }`}
        key={eventKey}
      >
        <div
          className={`td-event-icon ${
            malicious ? "danger" : "safe"
          }`}
        >
          {malicious ? (
            <ShieldAlert size={18} />
          ) : (
            <ShieldCheck size={18} />
          )}
        </div>

        <div className="td-event-info">
          <div className="td-event-title">
            <strong>{event.prediction}</strong>

            <span className={malicious ? "td-danger" : "td-safe"}>
              {malicious ? "Malicious flow" : "Benign flow"}
            </span>
          </div>

          <p>
            {event.source?.[0]}:{event.source?.[1]}
            <span className="td-arrow">→</span>
            {event.destination?.[0]}:{event.destination?.[1]}
          </p>

          <small>
            <Clock size={12} />
            {formatTime(event.timestamp)}
            <span className="td-meta-divider">·</span>
            Protocol {event.protocol}
          </small>
        </div>

        <div className="td-probability">
          <span>Attack probability</span>

          <strong className={malicious ? "td-danger" : "td-safe"}>
            {event.attack_probability ?? 0}%
          </strong>
        </div>

        <button
          className="td-expand-btn"
          onClick={() =>
            setExpandedFlow(expanded ? null : eventKey)
          }
          title="View SHAP explanation"
        >
          {expanded ? (
            <ChevronUp size={17} />
          ) : (
            <ChevronDown size={17} />
          )}

          <span>
            {expanded ? "Hide details" : "SHAP details"}
          </span>
        </button>

        {expanded && (
          <div className="td-explanation">
            <strong>
              <BrainCircuit size={15} />
              Top contributing features (SHAP)
            </strong>

            {event.explanation?.length ? (
              event.explanation.map((item, featureIndex) => (
                <div
                  className="td-feature"
                  key={`${item.feature}-${featureIndex}`}
                >
                  <span>{item.feature}</span>

                  <span
                    className={
                      item.impact >= 0
                        ? "td-danger"
                        : "td-safe"
                    }
                  >
                    {Number(item.impact).toFixed(4)}
                  </span>
                </div>
              ))
            ) : (
              <small>No explanation data available.</small>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <section className="td-page">

      {/* PAGE HEADER */}
      <div className="td-heading">
        <div>
          <div className="breadcrumb">
            THREXIS / Detection Engine
          </div>

          <h1>Threat Detection</h1>

          <p>
            Live network flow classification powered by
            XGBoost and SHAP.
          </p>
        </div>

        <div
          className={`td-connection ${
            connected ? "online" : "offline"
          }`}
        >
          <span className="td-dot" />
          {connected ? "ENGINE CONNECTED" : "ENGINE DISCONNECTED"}
        </div>
      </div>

      {/* ENGINE BANNER */}
      <div className="td-banner">
        <div className="td-banner-icon">
          <BrainCircuit size={23} />
        </div>

        <div>
          <strong>XGBoost Detection Engine</strong>
          <p>
            Live flow analysis with explainable predictions using SHAP.
          </p>
        </div>

        <button
          className="td-refresh"
          onClick={() => fetchDetectionData(true)}
          disabled={refreshing}
          title="Refresh detection data"
        >
          <RefreshCw
            size={16}
            className={refreshing ? "td-spin" : ""}
          />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* DETECTION STATISTICS */}
      <div className="td-section-header">
        <div>
          <h2>Detection Performance</h2>
          <p>Live model prediction statistics</p>
        </div>
      </div>

      <div className="td-stats-grid">
        <StatCard
          label="PROCESSED FLOWS"
          value={stats.processed_flows}
          icon={Activity}
          color="#42baff"
          detail="Flows analyzed by XGBoost"
        />

        <StatCard
          label="MALICIOUS FLOWS"
          value={stats.malicious_flows}
          icon={ShieldAlert}
          color="#ff7373"
          detail="Classified as malicious"
        />

        <StatCard
          label="BENIGN FLOWS"
          value={stats.benign_flows}
          icon={ShieldCheck}
          color="#38d6a1"
          detail="Classified as benign"
        />

        <StatCard
          label="DETECTION ERRORS"
          value={stats.detection_errors}
          icon={AlertTriangle}
          color="#f2a85f"
          detail="Model inference errors"
        />
      </div>

      {/* RISK DISTRIBUTION */}
      <div className="td-section-header">
        <div>
          <h2>Risk Distribution</h2>
          <p>Model probability-based risk categories</p>
        </div>
      </div>

      <div className="td-stats-grid">
        <StatCard
          label="HIGH RISK"
          value={stats.high_risk_flows}
          icon={ShieldAlert}
          color="#ff7373"
          detail="Probability ≥ 95%"
        />

        <StatCard
          label="MEDIUM RISK"
          value={stats.medium_risk_flows}
          icon={AlertTriangle}
          color="#f2a85f"
          detail="Probability ≥ 70%"
        />

        <StatCard
          label="LOW RISK"
          value={stats.low_risk_flows}
          icon={ShieldCheck}
          color="#38d6a1"
          detail="Probability below 70%"
        />
      </div>

      {/* NETWORK STATISTICS */}
      <div className="td-section-header">
        <div>
          <h2>Live Network Statistics</h2>
          <p>Packet capture and flow segmentation metrics</p>
        </div>

        <span
          className={`td-event-count ${
            captureRunning ? "td-safe" : "td-danger"
          }`}
        >
          {captureRunning ? "CAPTURE ACTIVE" : "CAPTURE STOPPED"}
        </span>
      </div>

      <div className="td-stats-grid">
        <StatCard
          label="CAPTURED PACKETS"
          value={networkStats.total_packets}
          icon={Activity}
          color="#42baff"
          detail="Packets received by monitor"
        />

        <StatCard
          label="UDP PACKETS"
          value={networkStats.udp_packets}
          icon={Network}
          color="#38d6a1"
          detail="UDP traffic received"
        />

        <StatCard
          label="TCP PACKETS"
          value={networkStats.tcp_packets}
          icon={Network}
          color="#a78bfa"
          detail="TCP traffic received"
        />

        <StatCard
          label="TOTAL FLOW SEGMENTS"
          value={networkStats.total_flows}
          icon={Layers3}
          color="#42baff"
          detail="Created by Flow Engine"
        />

        <StatCard
          label="COMPLETED SEGMENTS"
          value={networkStats.completed_flow_count}
          icon={ShieldCheck}
          color="#38d6a1"
          detail="Cumulative completed segments"
        />

        <StatCard
          label="ACTIVE FLOWS"
          value={networkStats.active_flows}
          icon={Radio}
          color="#42baff"
          detail="Currently being collected"
        />

        <StatCard
          label="TIMEOUT COMPLETIONS"
          value={networkStats.timeout_completed_flows}
          icon={Timer}
          color="#f2a85f"
          detail="Completed after idle timeout"
        />

        <StatCard
          label="PACKET-LIMIT COMPLETIONS"
          value={networkStats.packet_limit_completed_flows}
          icon={Layers3}
          color="#a78bfa"
          detail="Completed at packet limit"
        />

        <StatCard
          label="TCP CLOSE COMPLETIONS"
          value={networkStats.tcp_close_completed_flows}
          icon={ShieldCheck}
          color="#38d6a1"
          detail="Completed by FIN or RST"
        />
      </div>

      {/* DETECTION EVENTS */}
      <div className="td-section-header">
        <div>
          <h2>Detection Events</h2>
          <p>
            Latest completed flow segments processed by XGBoost
          </p>
        </div>

        <span className="td-event-count">
          {filteredEvents.length} MATCHING EVENTS
        </span>
      </div>

      {/* SEARCH AND FILTERS */}
      <div className="td-toolbar">
        <div className="td-search">
          <Search size={17} />

          <input
            type="text"
            placeholder="Search IP address, Flow ID or status..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="td-filter">
          <SlidersHorizontal size={16} />

          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="ALL">All flows</option>
            <option value="MALICIOUS">Malicious only</option>
            <option value="BENIGN">Benign only</option>
          </select>
        </div>

        <div className="td-filter">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="latest">Latest first</option>
            <option value="highest">
              Highest attack probability
            </option>
            <option value="lowest">
              Lowest attack probability
            </option>
          </select>
        </div>
      </div>

      {/* EVENT LIST */}
      {loading ? (
        <div className="td-empty">
          Loading detection data...
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="td-empty">
          <Network size={28} />

          <strong>No matching detection events</strong>

          <span>
            Try changing your search or filters, or generate network traffic.
          </span>
        </div>
      ) : (
        <>
          {maliciousEvents.length > 0 && (
            <div className="td-event-section">
              <div className="td-list-heading malicious-heading">
                <div>
                  <ShieldAlert size={18} />
                  <h3>Malicious Flows</h3>
                </div>

                <span>{maliciousEvents.length} on this page</span>
              </div>

              <div className="td-events-list">
                {maliciousEvents.map(renderEvent)}
              </div>
            </div>
          )}

          {benignEvents.length > 0 && (
            <div className="td-event-section">
              <div className="td-list-heading benign-heading">
                <div>
                  <ShieldCheck size={18} />
                  <h3>Benign Flows</h3>
                </div>

                <span>{benignEvents.length} on this page</span>
              </div>

              <div className="td-events-list">
                {benignEvents.map(renderEvent)}
              </div>
            </div>
          )}

          {/* PAGINATION */}
          <div className="td-pagination">
            <span>
              Showing{" "}
              <strong>{(page - 1) * PAGE_SIZE + 1}</strong>
              {" – "}
              <strong>
                {Math.min(
                  page * PAGE_SIZE,
                  filteredEvents.length
                )}
              </strong>
              {" of "}
              <strong>{filteredEvents.length}</strong>
            </span>

            <div className="td-page-controls">
              <button
                disabled={page === 1}
                onClick={() => {
                  setPage((current) => current - 1);
                  setExpandedFlow(null);
                }}
              >
                <ChevronLeft size={17} />
                Previous
              </button>

              <span>
                Page {page} / {totalPages}
              </span>

              <button
                disabled={page >= totalPages}
                onClick={() => {
                  setPage((current) => current + 1);
                  setExpandedFlow(null);
                }}
              >
                Next
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </>
      )}

      {/* FOOTER */}
      <div className="td-footer">
        <span>
          <span
            className={`td-dot ${
              connected ? "" : "td-dot-off"
            }`}
          />
          {connected
            ? "Backend API connected"
            : "Backend API unavailable"}
        </span>

        <span>
          Last updated:{" "}
          {lastUpdated
            ? lastUpdated.toLocaleTimeString()
            : "—"}
        </span>
      </div>

      <p className="td-disclaimer">
        Flow segments may represent portions of the same network
        connection. Risk categories are based on model probability.
        Live predictions are experimental and real-world detection
        accuracy is still being validated.
      </p>
    </section>
  );
}

export default ThreatDetection;
