
import { useEffect, useMemo, useState } from "react";
import {
  BrainCircuit,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Activity,
  Target,
  Search,
  ChevronDown,
  ChevronUp,
  Cpu,
  Zap,
} from "lucide-react";

const API = "http://127.0.0.1:5000";

function StatCard({ title, value, subtitle, icon: Icon, color }) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#111827] p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-400">{title}</p>
        <Icon size={19} style={{ color }} />
      </div>
      <h2 className="mt-3 text-3xl font-semibold text-white">{value}</h2>
      <p className="mt-2 text-xs text-gray-500">{subtitle}</p>
    </div>
  );
}

export default function AIAnalysis() {
  const [events, setEvents] = useState([]);
  const [stats, setStats] = useState({});
  const [selectedFlow, setSelectedFlow] = useState(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchData = async () => {
    try {
      const [eventsResponse, statsResponse] = await Promise.all([
        fetch(`${API}/api/threat-detection`),
        fetch(`${API}/api/threat-detection/stats`),
      ]);

      if (!eventsResponse.ok || !statsResponse.ok) {
        throw new Error("Unable to fetch AI analysis data");
      }

      const eventsData = await eventsResponse.json();
      const statsData = await statsResponse.json();

      const receivedEvents = eventsData.events || [];

      setEvents(receivedEvents);
      setStats(statsData.stats || statsData);

      setSelectedFlow((current) => {
        if (!current) return receivedEvents[0] || null;

        return (
          receivedEvents.find(
            (event) => event.flow_id === current.flow_id
          ) || receivedEvents[0] || null
        );
      });

      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);

  const filteredEvents = useMemo(() => {
    const query = search.toLowerCase();

    return events.filter((event) =>
      [
        event.flow_id,
        event.source,
        event.destination,
        event.prediction,
        event.risk_level,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  }, [events, search]);

  const explanation = selectedFlow?.explanation || [];

  const maxImpact = Math.max(
    0.000001,
    ...explanation.map((item) => Math.abs(Number(item.impact) || 0))
  );

  const formatProbability = (value) =>
    `${Number(value || 0).toFixed(2)}%`;

  const riskColor = (risk) => {
    if (risk === "HIGH") return "#ff405d";
    if (risk === "MEDIUM") return "#ff9f43";
    return "#35d69a";
  };

  return (
    <div className="min-h-screen space-y-6 bg-[#0b1120] p-6 text-white">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-purple-500/10 p-3">
              <BrainCircuit className="text-purple-400" size={25} />
            </div>
            <div>
              <h1 className="text-2xl font-semibold">AI Analysis</h1>
              <p className="mt-1 text-sm text-gray-400">
                Machine learning predictions and explainable AI insights
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={fetchData}
          className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#151e30] px-4 py-2 text-sm hover:bg-white/10"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {/* Model information */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-purple-500/20 bg-purple-500/5 p-5">
        <div className="flex items-center gap-3">
          <Cpu className="text-purple-400" size={23} />
          <div>
            <h3 className="font-medium">THREXIS XGBoost Model</h3>
            <p className="mt-1 text-xs text-gray-400">
              Binary Network Traffic Classification
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-sm text-emerald-400">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Model Loaded
        </div>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Analyzed Flows"
          value={stats.processed_flows ?? 0}
          subtitle="Recent detected network flows"
          icon={Activity}
          color="#60a5fa"
        />
        <StatCard
          title="High Risk"
          value={stats.high_risk_flows ?? 0}
          subtitle="Attack probability ≥ 95%"
          icon={ShieldAlert}
          color="#ff405d"
        />
        <StatCard
          title="Medium Risk"
          value={stats.medium_risk_flows ?? 0}
          subtitle="Attack probability 70–94.99%"
          icon={Target}
          color="#ff9f43"
        />
        <StatCard
          title="Low Risk"
          value={stats.low_risk_flows ?? 0}
          subtitle="Attack probability below 70%"
          icon={ShieldCheck}
          color="#35d69a"
        />
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          {error}. Check whether the THREXIS backend is running.
        </div>
      )}

      {/* Main analysis */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">

        {/* Flow list */}
        <div className="rounded-xl border border-white/10 bg-[#111827] xl:col-span-2">
          <div className="border-b border-white/10 p-5">
            <h2 className="font-semibold">Detected Network Flows</h2>
            <p className="mt-1 text-xs text-gray-500">
              Select a flow to inspect its AI explanation
            </p>

            <div className="mt-4 flex items-center gap-2 rounded-lg border border-white/10 bg-[#0b1120] px-3">
              <Search size={16} className="text-gray-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search flow, IP or risk..."
                className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-gray-600"
              />
            </div>
          </div>

          <div className="max-h-[550px] overflow-y-auto">
            {loading && events.length === 0 ? (
              <p className="p-6 text-sm text-gray-500">Loading flows...</p>
            ) : filteredEvents.length === 0 ? (
              <p className="p-6 text-sm text-gray-500">
                No detected flows available.
              </p>
            ) : (
              filteredEvents.map((event, index) => {
                const active =
                  selectedFlow?.flow_id === event.flow_id;

                return (
                  <button
                    key={event.flow_id || index}
                    onClick={() => setSelectedFlow(event)}
                    className={`w-full border-b border-white/5 p-4 text-left transition ${
                      active
                        ? "bg-purple-500/10"
                        : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="truncate text-sm font-medium">
                        {event.source}
                      </span>
                      <span
                        className="shrink-0 rounded-md px-2 py-1 text-[10px] font-semibold"
                        style={{
                          color: riskColor(event.risk_level),
                          background: `${riskColor(event.risk_level)}15`,
                        }}
                      >
                        {event.risk_level || "UNKNOWN"}
                      </span>
                    </div>

                    <p className="mt-2 truncate text-xs text-gray-500">
                      To: {event.destination}
                    </p>

                    <div className="mt-3 flex items-center justify-between text-xs">
                      <span className="text-gray-500">
                        {event.prediction || "Unknown"}
                      </span>
                      <span className="text-gray-300">
                        {formatProbability(event.attack_probability)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Selected flow analysis */}
        <div className="space-y-5 xl:col-span-3">

          <div className="rounded-xl border border-white/10 bg-[#111827] p-5">
            <h2 className="font-semibold">Prediction Analysis</h2>
            <p className="mt-1 text-xs text-gray-500">
              AI prediction and probability distribution
            </p>

            {!selectedFlow ? (
              <p className="py-10 text-center text-sm text-gray-500">
                Select a network flow to view analysis.
              </p>
            ) : (
              <>
                <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-gray-500">AI Risk Classification</p>
                    <h2
                      className="mt-2 text-3xl font-bold"
                      style={{ color: riskColor(selectedFlow.risk_level) }}
                    >
                      {selectedFlow.risk_level || "UNKNOWN"}
                    </h2>
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-gray-500">
                      Attack Probability
                    </p>
                    <h2 className="mt-2 text-3xl font-semibold">
                      {formatProbability(selectedFlow.attack_probability)}
                    </h2>
                  </div>
                </div>

                <div className="mt-6 space-y-4">
                  <div>
                    <div className="mb-2 flex justify-between text-sm">
                      <span className="text-gray-400">Malicious Probability</span>
                      <span className="text-red-400">
                        {formatProbability(selectedFlow.attack_probability)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-red-500"
                        style={{
                          width: `${Math.min(100, Math.max(0, Number(selectedFlow.attack_probability) || 0))}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex justify-between text-sm">
                      <span className="text-gray-400">Benign Probability</span>
                      <span className="text-emerald-400">
                        {formatProbability(selectedFlow.benign_probability)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{
                          width: `${Math.min(100, Math.max(0, Number(selectedFlow.benign_probability) || 0))}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* SHAP */}
          <div className="rounded-xl border border-white/10 bg-[#111827] p-5">
            <div className="flex items-center gap-2">
              <Zap size={19} className="text-purple-400" />
              <div>
                <h2 className="font-semibold">Explainable AI — SHAP</h2>
                <p className="mt-1 text-xs text-gray-500">
                  Top features influencing the selected prediction
                </p>
              </div>
            </div>

            {!selectedFlow ? (
              <p className="mt-6 text-sm text-gray-500">
                Select a flow to view its feature explanation.
              </p>
            ) : explanation.length === 0 ? (
              <p className="mt-6 text-sm text-gray-500">
                No SHAP explanation available for this flow.
              </p>
            ) : (
              <div className="mt-6 space-y-5">
                {explanation.map((item, index) => {
                  const impact = Number(item.impact) || 0;
                  const positive = impact >= 0;
                  const width = Math.max(
                    2,
                    (Math.abs(impact) / maxImpact) * 100
                  );

                  return (
                    <div key={`${item.feature}-${index}`}>
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <span className="truncate text-sm text-gray-300">
                          {item.feature}
                        </span>
                        <span
                          className={`shrink-0 text-xs font-medium ${
                            positive ? "text-red-400" : "text-emerald-400"
                          }`}
                        >
                          {impact.toFixed(5)}
                        </span>
                      </div>

                      <div className="h-2 overflow-hidden rounded-full bg-white/5">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${width}%`,
                            background: positive ? "#ff405d" : "#35d69a",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-4 border-t border-white/10 pt-4 text-xs text-gray-500">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-red-400" />
                Pushes toward malicious
              </span>
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Pushes toward benign
              </span>
            </div>
          </div>

        </div>
      </div>

      <p className="text-xs text-gray-600">
        AI probabilities and SHAP values are model outputs, not independent
        confirmation of a real-world attack.
      </p>
    </div>
  );
}
