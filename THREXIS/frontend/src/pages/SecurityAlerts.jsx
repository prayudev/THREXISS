
import { useEffect, useMemo, useState } from "react";
import {
  ShieldAlert,
  Search,
  RefreshCw,
  Clock,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  BrainCircuit,
  AlertTriangle,
  Activity,
  SlidersHorizontal,
} from "lucide-react";

const API = "http://127.0.0.1:5000";
const PAGE_SIZE = 10;

function SecurityAlerts() {
  const [alerts, setAlerts] = useState([]);
  const [detectionStats, setDetectionStats] = useState({
    processed_flows: 0,
    benign_flows: 0,
    malicious_flows: 0,
    high_risk_flows: 0,
    medium_risk_flows: 0,
    low_risk_flows: 0,
  });

  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("highest");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(null);

  // Fetch alerts and overall detection statistics
  const fetchAlerts = async () => {
    try {
      const [alertsResponse, statsResponse] = await Promise.all([
        fetch(`${API}/api/security-alerts`),
        fetch(`${API}/api/threat-detection/stats`),
      ]);

      if (!alertsResponse.ok || !statsResponse.ok) {
        throw new Error("API request failed");
      }

      const alertsData = await alertsResponse.json();
      const statsData = await statsResponse.json();

      setAlerts(alertsData.alerts || []);
      setDetectionStats(statsData);

      setConnected(true);
      setLastUpdated(new Date());
    } catch (error) {
      setConnected(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAlerts();

    const interval = setInterval(fetchAlerts, 3000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    setPage(1);
    setExpanded(null);
  }, [search, riskFilter, sortBy]);

  // Risk classification
  const getRisk = (probability) => {
    const value = Number(probability) || 0;

    if (value > 90) return "HIGH";
    if (value > 85) return "MEDIUM";

    return "NORMAL";
  };

  // Search, filter and sort actual malicious alerts
  const filteredAlerts = useMemo(() => {
    let result = [...alerts];

    if (riskFilter !== "ALL") {
      result = result.filter(
        (alert) =>
          getRisk(alert.attack_probability) === riskFilter
      );
    }

    if (search.trim()) {
      const query = search.toLowerCase();

      result = result.filter((alert) => {
        const source = `${alert.source?.[0] || ""}:${alert.source?.[1] || ""}`;
        const destination = `${alert.destination?.[0] || ""}:${alert.destination?.[1] || ""}`;

        return (
          source.toLowerCase().includes(query) ||
          destination.toLowerCase().includes(query) ||
          String(alert.flow_id || "").toLowerCase().includes(query)
        );
      });
    }

    if (sortBy === "latest") {
      result.sort(
        (a, b) =>
          new Date(b.timestamp).getTime() -
          new Date(a.timestamp).getTime()
      );
    } else {
      result.sort(
        (a, b) =>
          (Number(b.attack_probability) || 0) -
          (Number(a.attack_probability) || 0)
      );
    }

    return result;
  }, [alerts, search, riskFilter, sortBy]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAlerts.length / PAGE_SIZE)
  );

  const currentAlerts = filteredAlerts.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  // Statistics come from the detection stats API
  const totalProcessed = detectionStats.processed_flows || 0;

  const totalAlerts = detectionStats.malicious_flows || 0;

  const highRisk = detectionStats.high_risk_flows || 0;

  const mediumRisk = detectionStats.medium_risk_flows || 0;

  const normalRisk = detectionStats.low_risk_flows || 0;

  const formatTime = (value) => {
    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleString();
  };

  return (
    <section className="sa-page">
      {/* Header */}
      <div className="sa-header">
        <div>
          <div className="breadcrumb">
            THREXIS / Security Center
          </div>

          <h1>Security Alerts</h1>

          <p>
            Monitor and investigate malicious network activity detected by THREXIS.
          </p>
        </div>

        <div className={`sa-status ${connected ? "online" : "offline"}`}>
          <span className="td-dot" />
          {connected ? "ALERT SYSTEM ONLINE" : "API DISCONNECTED"}
        </div>
      </div>

      {/* Monitoring Banner */}
      <div className="sa-banner">
        <div className="sa-banner-icon">
          <ShieldAlert size={23} />
        </div>

        <div>
          <strong>Threat Monitoring Center</strong>
          <p>
            XGBoost continuously analyzes network flows and identifies
            suspicious activity.
          </p>
        </div>

        <button className="sa-refresh" onClick={fetchAlerts}>
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>

      {/* Statistics */}
      <div className="sa-stats">
        <div className="sa-stat">
          <span>
            <Activity size={17} /> TOTAL FLOWS
          </span>

          <strong>{totalProcessed}</strong>

          <small>Network flows processed by AI</small>
        </div>

        <div className="sa-stat high">
          <span>
            <AlertTriangle size={17} /> HIGH RISK
          </span>

          <strong>{highRisk}</strong>

          <small>Attack probability above 90%</small>
        </div>

        <div className="sa-stat medium">
          <span>
            <ShieldAlert size={17} /> MEDIUM RISK
          </span>

          <strong>{mediumRisk}</strong>

          <small>Attack probability above 85% to 90%</small>
        </div>

        <div className="sa-stat low">
          <span>
            <ShieldAlert size={17} /> NORMAL
          </span>

          <strong>{normalRisk}</strong>

          <small>Attack probability 85% or below</small>
        </div>
      </div>

      {/* Detected Threats */}
      <div className="sa-section-heading">
        <div>
          <h2>Detected Threats</h2>

          <p>
            Malicious network flows requiring attention
          </p>
        </div>

        <span>{filteredAlerts.length} ALERTS</span>
      </div>

      {/* Toolbar */}
      <div className="sa-toolbar">
        <div className="sa-search">
          <Search size={17} />

          <input
            placeholder="Search IP address or Flow ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="sa-select">
          <SlidersHorizontal size={15} />

          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
          >
            <option value="ALL">All risk levels</option>
            <option value="HIGH">High risk</option>
            <option value="MEDIUM">Medium risk</option>
            <option value="NORMAL">Normal</option>
          </select>
        </div>

        <div className="sa-select">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="highest">Highest probability</option>
            <option value="latest">Latest first</option>
          </select>
        </div>
      </div>

      {/* Alert List */}
      {loading ? (
        <div className="sa-empty">
          Loading security alerts...
        </div>
      ) : filteredAlerts.length === 0 ? (
        <div className="sa-empty">
          <ShieldAlert size={32} />

          <strong>No security alerts found</strong>

          <span>
            {alerts.length === 0
              ? "No malicious flows have been detected yet. THREXIS is monitoring network activity."
              : "Try changing your search or risk filters."}
          </span>
        </div>
      ) : (
        <>
          <div className="sa-alert-list">
            {currentAlerts.map((alert, index) => {
              const risk = getRisk(alert.attack_probability);

              const alertKey = `${alert.flow_id}-${index}`;

              const isExpanded = expanded === alertKey;

              return (
                <article
                  className={`sa-alert ${risk.toLowerCase()}`}
                  key={alertKey}
                >
                  <div className="sa-alert-icon">
                    <ShieldAlert size={19} />
                  </div>

                  <div className="sa-alert-info">
                    <div className="sa-alert-title">
                      <strong>
                        Malicious Network Activity
                      </strong>

                      <span className={`sa-risk ${risk.toLowerCase()}`}>
                        {risk} RISK
                      </span>
                    </div>

                    <p>
                      {alert.source?.[0]}:{alert.source?.[1]}

                      <span>→</span>

                      {alert.destination?.[0]}:{alert.destination?.[1]}
                    </p>

                    <small>
                      <Clock size={12} />

                      {formatTime(alert.timestamp)}

                      <span>·</span>

                      Protocol {alert.protocol}
                    </small>
                  </div>

                  <div className="sa-probability">
                    <small>Attack probability</small>

                    <strong>
                      {Number(alert.attack_probability ?? 0).toFixed(2)}%
                    </strong>
                  </div>

                  <button
                    className="sa-details-btn"
                    onClick={() =>
                      setExpanded(isExpanded ? null : alertKey)
                    }
                  >
                    {isExpanded ? "Hide" : "Investigate"}

                    {isExpanded
                      ? <ChevronUp size={15} />
                      : <ChevronDown size={15} />}
                  </button>

                  {/* SHAP Explanation */}
                  {isExpanded && (
                    <div className="sa-explanation">
                      <strong>
                        <BrainCircuit size={15} />
                        AI Explanation — SHAP Features
                      </strong>

                      {alert.explanation?.length ? (
                        alert.explanation.map((item, featureIndex) => (
                          <div
                            className="sa-feature"
                            key={`${item.feature}-${featureIndex}`}
                          >
                            <span>{item.feature}</span>

                            <strong
                              className={
                                item.impact >= 0
                                  ? "positive"
                                  : "negative"
                              }
                            >
                              {Number(item.impact).toFixed(4)}
                            </strong>
                          </div>
                        ))
                      ) : (
                        <small>
                          No SHAP explanation available.
                        </small>
                      )}

                      <div className="sa-flow-id">
                        <span>Flow ID</span>

                        <code>{alert.flow_id}</code>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          <div className="sa-pagination">
            <span>
              Showing {(page - 1) * PAGE_SIZE + 1}–
              {Math.min(page * PAGE_SIZE, filteredAlerts.length)}
              {" of "}
              {filteredAlerts.length}
            </span>

            <div>
              <button
                disabled={page === 1}
                onClick={() => {
                  setPage((p) => p - 1);
                  setExpanded(null);
                }}
              >
                <ChevronLeft size={16} />
                Previous
              </button>

              <span>
                Page {page} / {totalPages}
              </span>

              <button
                disabled={page >= totalPages}
                onClick={() => {
                  setPage((p) => p + 1);
                  setExpanded(null);
                }}
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </>
      )}

      {/* Footer */}
      <div className="sa-footer">
        <span>
          <span
            className={`td-dot ${connected ? "" : "td-dot-off"}`}
          />

          {connected
            ? "Security API connected"
            : "Security API unavailable"}
        </span>

        <span>
          Last updated:{" "}
          {lastUpdated
            ? lastUpdated.toLocaleTimeString()
            : "—"}
        </span>
      </div>

      <p className="sa-disclaimer">
        Risk levels are based on model attack probability thresholds,
        not independently verified severity. Live feature extraction
        and real-world detection accuracy are still being validated.
      </p>
    </section>
  );
}

export default SecurityAlerts;
