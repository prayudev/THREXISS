
import { useEffect, useMemo, useState } from "react";
import {
  FileText,
  Download,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Activity,
  CalendarDays,
  Search,
} from "lucide-react";

const API = "http://127.0.0.1:5000";

export default function Reports() {
  const [events, setEvents] = useState([]);
  const [stats, setStats] = useState({});
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchReports = async () => {
    try {
      const [eventsRes, statsRes] = await Promise.all([
        fetch(`${API}/api/threat-detection`),
        fetch(`${API}/api/threat-detection/stats`),
      ]);

      if (!eventsRes.ok || !statsRes.ok) {
        throw new Error("Failed to fetch report data");
      }

      const eventsData = await eventsRes.json();
      const statsData = await statsRes.json();

      setEvents(eventsData.events || []);
      setStats(statsData.stats || statsData);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
    const interval = setInterval(fetchReports, 10000);
    return () => clearInterval(interval);
  }, []);

  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      const query = search.toLowerCase();

      const matchesSearch = [
        event.flow_id,
        event.source,
        event.destination,
        event.prediction,
        event.risk_level,
        event.protocol,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);

      const eventDate = event.timestamp
        ? new Date(event.timestamp)
        : null;

      const matchesStart =
        !startDate ||
        (eventDate &&
          !Number.isNaN(eventDate.getTime()) &&
          eventDate >= new Date(`${startDate}T00:00:00`));

      const matchesEnd =
        !endDate ||
        (eventDate &&
          !Number.isNaN(eventDate.getTime()) &&
          eventDate <= new Date(`${endDate}T23:59:59.999`));

      return matchesSearch && matchesStart && matchesEnd;
    });
  }, [events, search, startDate, endDate]);

  const riskCounts = useMemo(() => ({
    high: filteredEvents.filter((e) => e.risk_level === "HIGH").length,
    medium: filteredEvents.filter((e) => e.risk_level === "MEDIUM").length,
    low: filteredEvents.filter((e) => e.risk_level === "LOW").length,
  }), [filteredEvents]);

  // FIXED CSV DOWNLOAD
  const downloadCSV = () => {
    if (filteredEvents.length === 0) return;

    const headers = [
      "Timestamp",
      "Flow ID",
      "Source",
      "Destination",
      "Protocol",
      "Prediction",
      "Risk Level",
      "Attack Probability",
      "Benign Probability",
    ];

    const escapeCSV = (value) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const rows = filteredEvents.map((event) => [
      event.timestamp,
      event.flow_id,
      event.source,
      event.destination,
      event.protocol,
      event.prediction,
      event.risk_level,
      event.attack_probability,
      event.benign_probability,
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCSV).join(","))
      .join("\r\n");

    const blob = new Blob(
      ["\uFEFF" + csvContent],
      { type: "text/csv;charset=utf-8" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.setAttribute(
      "download",
      `THREXIS_Security_Report_${new Date().toISOString().slice(0, 10)}.csv`
    );

    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1500);
  };

  const printReport = () => {
    window.print();
  };

  const formatDate = (value) => {
    if (!value) return "N/A";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? "N/A"
      : date.toLocaleString();
  };

  const reportGeneratedAt = new Date().toLocaleString();

  return (
    <div className="min-h-screen space-y-6 bg-[#0b1120] p-6 text-white">

      <style>{`
        @media print {
          @page {
            size: landscape;
            margin: 12mm;
          }

          html, body, #root {
            background: white !important;
            color: black !important;
            min-height: 0 !important;
            height: auto !important;
          }

          body * {
            visibility: hidden !important;
          }

          .print-report,
          .print-report * {
            visibility: visible !important;
          }

          .print-report {
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            background: white !important;
            color: black !important;
            border: none !important;
            box-shadow: none !important;
          }

          .print-report .print-heading {
            display: block !important;
            margin-bottom: 18px !important;
          }

          .print-report h1,
          .print-report h2,
          .print-report p,
          .print-report span,
          .print-report td,
          .print-report th {
            color: black !important;
          }

          .print-report .print-meta {
            color: #555 !important;
          }

          .print-report .print-table-wrapper {
            overflow: visible !important;
          }

          .print-report table {
            width: 100% !important;
            min-width: 0 !important;
            border-collapse: collapse !important;
            background: white !important;
          }

          .print-report thead {
            display: table-header-group !important;
          }

          .print-report tr {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }

          .print-report th,
          .print-report td {
            border: 1px solid #d1d5db !important;
            padding: 8px !important;
            color: black !important;
            font-size: 9px !important;
            background: white !important;
            white-space: normal !important;
          }

          .print-report th {
            background: #edf1f5 !important;
            font-weight: 700 !important;
          }

          .print-report .print-risk-high {
            color: #dc2626 !important;
            font-weight: bold !important;
          }

          .print-report .print-risk-medium {
            color: #c2410c !important;
            font-weight: bold !important;
          }

          .print-report .print-risk-low {
            color: #15803d !important;
            font-weight: bold !important;
          }

          .print-report .print-footer {
            display: block !important;
            margin-top: 16px !important;
            border-top: 1px solid #d1d5db !important;
            padding-top: 8px !important;
            font-size: 9px !important;
          }
        }

        .print-heading,
        .print-footer {
          display: none;
        }
      `}</style>

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-500/10 p-3">
            <FileText className="text-blue-400" size={25} />
          </div>

          <div>
            <h1 className="text-2xl font-semibold">Security Reports</h1>
            <p className="mt-1 text-sm text-gray-400">
              Network activity and threat detection reports
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={fetchReports}
            className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#151e30] px-4 py-2 text-sm hover:bg-white/10"
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          <button
            onClick={downloadCSV}
            disabled={filteredEvents.length === 0}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium hover:bg-blue-500 disabled:opacity-40"
          >
            <Download size={16} />
            Export CSV
          </button>

          <button
            onClick={printReport}
            disabled={filteredEvents.length === 0}
            className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#151e30] px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-40"
          >
            <Printer size={16} />
            Print Report
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          {error}. Check the backend connection.
        </div>
      )}

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Total Analyzed" value={stats.processed_flows ?? 0} icon={Activity} color="#60a5fa" />
        <StatCard title="Malicious Flows" value={stats.malicious_flows ?? 0} icon={ShieldAlert} color="#ff405d" />
        <StatCard title="Benign Flows" value={stats.benign_flows ?? 0} icon={ShieldCheck} color="#35d69a" />
        <StatCard title="Detection Errors" value={stats.detection_errors ?? 0} icon={Activity} color="#ff9f43" />
      </div>

      {/* Risk Distribution */}
      <div className="rounded-xl border border-white/10 bg-[#111827] p-5">
        <h2 className="font-semibold">Risk Distribution</h2>
        <p className="mt-1 text-xs text-gray-500">
          Risk levels in the currently filtered report
        </p>

        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-3">
          <RiskBox label="HIGH RISK" value={riskCounts.high} color="#ff405d" />
          <RiskBox label="MEDIUM RISK" value={riskCounts.medium} color="#ff9f43" />
          <RiskBox label="LOW RISK" value={riskCounts.low} color="#35d69a" />
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-white/10 bg-[#111827] p-5">
        <div className="mb-4 flex items-center gap-2">
          <CalendarDays size={18} className="text-blue-400" />
          <h2 className="font-semibold">Report Filters</h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-2 block text-xs text-gray-400">Search</label>
            <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#0b1120] px-3">
              <Search size={16} className="text-gray-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search IP, flow or risk..."
                className="w-full bg-transparent py-3 text-sm outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs text-gray-400">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0b1120] px-3 py-3 text-sm text-white outline-none"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs text-gray-400">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0b1120] px-3 py-3 text-sm text-white outline-none"
            />
          </div>
        </div>

        <button
          onClick={() => {
            setSearch("");
            setStartDate("");
            setEndDate("");
          }}
          className="mt-4 text-xs text-blue-400 hover:text-blue-300"
        >
          Clear Filters
        </button>
      </div>

      {/* Detection Report */}
      <div className="print-report overflow-hidden rounded-xl border border-white/10 bg-[#111827]">

        <div className="print-heading">
          <h1 className="text-2xl font-bold">THREXIS</h1>
          <h2 className="mt-2 text-xl font-bold">Security Detection Report</h2>

          <p className="print-meta mt-2 text-sm">
            Generated: {reportGeneratedAt}
          </p>

          <p className="print-meta mt-1 text-sm">
            Total Records: {filteredEvents.length}
          </p>

          <div className="mt-3 flex gap-6 text-sm">
            <span>HIGH: {riskCounts.high}</span>
            <span>MEDIUM: {riskCounts.medium}</span>
            <span>LOW: {riskCounts.low}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-5">
          <div>
            <h2 className="font-semibold">Detection Report</h2>
            <p className="mt-1 text-xs text-gray-500">
              Recent network flow predictions
            </p>
          </div>

          <span className="rounded-lg bg-blue-500/10 px-3 py-2 text-xs text-blue-400">
            {filteredEvents.length} Records
          </span>
        </div>

        <div className="print-table-wrapper overflow-x-auto">
          <table className="w-full min-w-[950px] text-left text-sm">
            <thead className="bg-[#0b1120] text-xs text-gray-400">
              <tr>
                <th className="px-5 py-4">Timestamp</th>
                <th className="px-5 py-4">Source</th>
                <th className="px-5 py-4">Destination</th>
                <th className="px-5 py-4">Protocol</th>
                <th className="px-5 py-4">Prediction</th>
                <th className="px-5 py-4">Risk</th>
                <th className="px-5 py-4">Attack Probability</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-white/5">
              {loading && events.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-5 py-10 text-center text-gray-500">
                    Loading reports...
                  </td>
                </tr>
              ) : filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-5 py-10 text-center text-gray-500">
                    No matching records found.
                  </td>
                </tr>
              ) : (
                filteredEvents.map((event, index) => (
                  <tr key={event.flow_id || index} className="hover:bg-white/[0.02]">
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-gray-400">
                      {formatDate(event.timestamp)}
                    </td>
                    <td className="px-5 py-4 text-xs text-gray-300">
                      {event.source}
                    </td>
                    <td className="px-5 py-4 text-xs text-gray-300">
                      {event.destination}
                    </td>
                    <td className="px-5 py-4 text-gray-400">
                      {event.protocol ?? "N/A"}
                    </td>
                    <td className="px-5 py-4 text-xs">
                      {event.prediction || "N/A"}
                    </td>
                    <td className={`px-5 py-4 text-xs font-semibold ${
                      event.risk_level === "HIGH"
                        ? "print-risk-high text-red-400"
                        : event.risk_level === "MEDIUM"
                          ? "print-risk-medium text-orange-400"
                          : "print-risk-low text-emerald-400"
                    }`}>
                      {event.risk_level || "UNKNOWN"}
                    </td>
                    <td className="px-5 py-4 font-medium">
                      {Number(event.attack_probability || 0).toFixed(2)}%
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="print-footer">
          THREXIS | AI-Powered Network Intrusion Detection & Anomaly Analysis System
          <br />
          This report contains recent retained detection events.
        </div>
      </div>

      <p className="text-xs text-gray-600">
        Reports reflect the recent detection events retained by THREXIS.
        They are not a complete historical archive.
      </p>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, color }) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#111827] p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-400">{title}</p>
        <Icon size={19} style={{ color }} />
      </div>
      <h2 className="mt-3 text-3xl font-semibold">{value}</h2>
    </div>
  );
}

function RiskBox({ label, value, color }) {
  return (
    <div className="rounded-lg border border-white/10 bg-[#0b1120] p-4">
      <p className="text-xs font-medium" style={{ color }}>{label}</p>
      <h3 className="mt-2 text-3xl font-semibold">{value}</h3>
    </div>
  );
}
