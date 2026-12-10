
import { Fragment, useEffect, useMemo, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  CircleMarker,
  Polyline,
  Popup,
  Tooltip
} from "react-leaflet";
import L from "leaflet";
import {
  Activity,
  Globe2,
  MapPin,
  ShieldAlert,
  RefreshCw,
  Search,
  Wifi,
  AlertTriangle,
  Crosshair
} from "lucide-react";
import "leaflet/dist/leaflet.css";

const API = "http://127.0.0.1:5000";

const MONITORING_STATION = [28.4744, 77.504];

const destinationIcon = L.divIcon({
  className: "attack-destination-icon",
  html: `<div class="destination-pulse"><span></span></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14]
});

function createArrowIcon(rotation, color) {
  return L.divIcon({
    className: "attack-arrow-icon",
    html: `
      <div
        class="attack-arrow"
        style="--arrow-color:${color};transform:rotate(${rotation}deg)"
      >➤</div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12]
  });
}

function getRiskLevel(probability) {
  if (probability > 90) return "HIGH";
  if (probability > 85) return "MEDIUM";
  return "NORMAL";
}

function getRiskColor(risk) {
  if (risk === "HIGH") return "#ff405d";
  if (risk === "MEDIUM") return "#ff9f43";
  return "#35d69a";
}

function getCoordinates(endpoint) {
  if (
    endpoint?.latitude == null ||
    endpoint?.longitude == null ||
    endpoint.latitude === "" ||
    endpoint.longitude === ""
  ) {
    return null;
  }

  const lat = Number(endpoint.latitude);
  const lon = Number(endpoint.longitude);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 || lat > 90 ||
    lon < -180 || lon > 180
  ) {
    return null;
  }

  return [lat, lon];
}

function getRoute(source, destination) {
  const [lat1, lon1] = source;
  const [lat2, lon2] = destination;

  const dx = lon2 - lon1;
  const dy = lat2 - lat1;
  const distance = Math.sqrt(dx * dx + dy * dy);

  if (distance < 0.01) {
    const radius = 0.25;
    const points = [];

    for (let i = 0; i <= 40; i++) {
      const angle = (i / 40) * Math.PI * 2;

      points.push([
        lat1 + Math.sin(angle) * radius,
        lon1 + (Math.cos(angle) - 1) * radius
      ]);
    }

    return points;
  }

  const offset = Math.min(7, Math.max(1.5, distance * 0.10));

  const control = [
    (lat1 + lat2) / 2 + (dx / distance) * offset,
    (lon1 + lon2) / 2 - (dy / distance) * offset
  ];

  const points = [];

  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const inverse = 1 - t;

    points.push([
      inverse * inverse * lat1 +
        2 * inverse * t * control[0] +
        t * t * lat2,

      inverse * inverse * lon1 +
        2 * inverse * t * control[1] +
        t * t * lon2
    ]);
  }

  return points;
}

function getBearing(start, end) {
  const lat1 = start[0] * Math.PI / 180;
  const lat2 = end[0] * Math.PI / 180;
  const deltaLon = (end[1] - start[1]) * Math.PI / 180;

  const y = Math.sin(deltaLon) * Math.cos(lat2);

  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLon);

  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360 - 90;
}

function getConnectionKey(item, source, destination) {
  const sourceIP = item.source?.ip;
  const destinationIP = item.destination?.ip;

  if (sourceIP && destinationIP) {
    return `${sourceIP}->${destinationIP}`;
  }

  return [
    source[0].toFixed(3),
    source[1].toFixed(3),
    destination[0].toFixed(3),
    destination[1].toFixed(3)
  ].join("|");
}

function AttackMap() {
  const [locations, setLocations] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [stats, setStats] = useState({});
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchMapData = async () => {
    try {
      const response = await fetch(`${API}/api/attack-map`);

      if (!response.ok) {
        throw new Error("Attack Map API request failed");
      }

      const result = await response.json();

      if (result.status !== "success") {
        throw new Error("Unable to load attack map data");
      }

      setLocations(result.locations || []);
      setRoutes(result.routes || []);
      setStats(result);
      setError("");
    } catch (err) {
      setError(err.message || "Backend connection failed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMapData();

    const interval = setInterval(fetchMapData, 5000);

    return () => clearInterval(interval);
  }, []);

  // Aggregate flows into unique source-destination connections.
  const mappedRoutes = useMemo(() => {
    const groups = new Map();

    routes.forEach((item, index) => {
      const source = getCoordinates(item.source);
      const destination = getCoordinates(item.destination);

      if (!source || !destination) return;

      const key = getConnectionKey(item, source, destination);

      if (!groups.has(key)) {
        groups.set(key, {
          key,
          source,
          destination,
          sourceData: item.source,
          destinationData: item.destination,
          flows: [],
          high: 0,
          medium: 0,
          normal: 0,
          maxProbability: 0
        });
      }

      const group = groups.get(key);
      const probability = Number(item.attack_probability || 0);
      const risk = getRiskLevel(probability);

      group.flows.push({
        ...item,
        probability,
        risk,
        index
      });

      if (risk === "HIGH") group.high++;
      else if (risk === "MEDIUM") group.medium++;
      else group.normal++;

      group.maxProbability = Math.max(
        group.maxProbability,
        probability
      );
    });

    return Array.from(groups.values()).map((group, index) => {
      const riskLevel =
        group.high > 0 ? "HIGH" :
        group.medium > 0 ? "MEDIUM" :
        "NORMAL";

      const path = getRoute(group.source, group.destination);
      const middle = path[Math.floor(path.length / 2)];

      const nextPoint =
        path[Math.min(path.length - 1, Math.floor(path.length / 2) + 1)];

      return {
        ...group,
        key: `${group.key}-${index}`,
        path,
        middle,
        bearing: getBearing(middle, nextPoint),
        riskLevel,
        color: getRiskColor(riskLevel),
        flowCount: group.flows.length
      };
    });
  }, [routes]);

  // Country-wise source summary from the actual route records.
  const countrySummary = useMemo(() => {
    const countries = new Map();

    routes.forEach(item => {
      const country = item.source?.country || "Unknown";
      const city = item.source?.city || "Unknown";
      const probability = Number(item.attack_probability || 0);
      const risk = getRiskLevel(probability);

      if (!countries.has(country)) {
        countries.set(country, {
          country,
          flows: 0,
          high: 0,
          medium: 0,
          normal: 0,
          cities: new Set(),
          maxProbability: 0
        });
      }

      const entry = countries.get(country);

      entry.flows++;
      entry.cities.add(city);
      entry.maxProbability = Math.max(
        entry.maxProbability,
        probability
      );

      if (risk === "HIGH") entry.high++;
      else if (risk === "MEDIUM") entry.medium++;
      else entry.normal++;
    });

    return Array.from(countries.values())
      .map(item => ({
        ...item,
        cities: Array.from(item.cities).filter(city => city !== "Unknown")
      }))
      .sort((a, b) => b.flows - a.flows);
  }, [routes]);

  // Create one labelled source marker per distinct city/location.
  const sourceMarkers = useMemo(() => {
    const markers = new Map();

    routes.forEach(item => {
      const position = getCoordinates(item.source);
      if (!position) return;

      const country = item.source?.country || "Unknown country";
      const city = item.source?.city || "Unknown city";

      const key = [
        country,
        city,
        position[0].toFixed(2),
        position[1].toFixed(2)
      ].join("|");

      if (!markers.has(key)) {
        markers.set(key, {
          key,
          position,
          country,
          city,
          flows: 0,
          malicious: 0
        });
      }

      const marker = markers.get(key);
      marker.flows++;

      if (getRiskLevel(Number(item.attack_probability || 0)) !== "NORMAL") {
        marker.malicious++;
      }
    });

    return Array.from(markers.values());
  }, [routes]);

  const mappedFlowCount = mappedRoutes.reduce(
    (total, route) => total + route.flowCount,
    0
  );

  const totalHigh = countrySummary.reduce((sum, item) => sum + item.high, 0);
  const totalMedium = countrySummary.reduce((sum, item) => sum + item.medium, 0);
  const totalNormal = countrySummary.reduce((sum, item) => sum + item.normal, 0);

  const filteredLocations = useMemo(() => {
    const query = search.toLowerCase().trim();

    return locations
      .filter(item =>
        Number(item.malicious_flows ?? item.attack_count ?? 0) > 0
      )
      .filter(item =>
        [
          item.ip,
          item.country,
          item.city,
          item.isp
        ].some(value =>
          String(value || "").toLowerCase().includes(query)
        )
      );
  }, [locations, search]);

  return (
    <section className="attack-page">

      {/* Heading */}
      <div className="attack-heading">
        <div>
          <div className="attack-eyebrow">
            <Globe2 size={15} />
            GLOBAL THREAT INTELLIGENCE
          </div>

          <h1>Attack Origin Map</h1>

          <p>
            Live geographical monitoring of network traffic and threat origins.
          </p>
        </div>

        <button className="attack-refresh" onClick={fetchMapData}>
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {/* Statistics */}
      <div className="attack-stats">

        <div className="attack-stat-card">
          <div className="attack-stat-icon red">
            <ShieldAlert size={19} />
          </div>
          <div>
            <span>Malicious Events</span>
            <strong>{stats.total_malicious_events ?? 0}</strong>
          </div>
        </div>

        <div className="attack-stat-card">
          <div className="attack-stat-icon blue">
            <Globe2 size={19} />
          </div>
          <div>
            <span>Source Countries</span>
            <strong>{countrySummary.length}</strong>
          </div>
        </div>

        <div className="attack-stat-card">
          <div className="attack-stat-icon green">
            <MapPin size={19} />
          </div>
          <div>
            <span>Mapped Locations</span>
            <strong>{stats.mapped_ips ?? 0}</strong>
          </div>
        </div>

        <div className="attack-stat-card">
          <div className="attack-stat-icon amber">
            <AlertTriangle size={19} />
          </div>
          <div>
            <span>Unmapped IPs</span>
            <strong>{stats.unmapped_ips ?? 0}</strong>
          </div>
        </div>

      </div>

      {error && (
        <div className="attack-error">
          <AlertTriangle size={17} />
          {error}
        </div>
      )}

      {/* Global map */}
      <div className="attack-map-panel">

        <div className="attack-map-topbar">
          <div>
            <span className="attack-live-dot"></span>
            LIVE GLOBAL THREAT MAP

            <span className="attack-map-subtitle">
              Auto-refresh: 5 seconds
            </span>
          </div>

          <span className="attack-map-count">
            {mappedFlowCount} FLOWS · {mappedRoutes.length} CONNECTIONS
          </span>
        </div>

        <div className="attack-map-container">

          <MapContainer
            center={[20, 0]}
            zoom={2}
            minZoom={2}
            maxZoom={10}
            scrollWheelZoom={true}
            zoomAnimation={true}
            markerZoomAnimation={true}
            worldCopyJump={true}
            className="attack-leaflet-map"
          >

            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              updateWhenZooming={false}
              updateWhenIdle={true}
            />

            {/* Country and city source labels */}
            {sourceMarkers.map(marker => (
              <CircleMarker
                key={marker.key}
                center={marker.position}
                radius={marker.malicious > 0 ? 9 : 7}
                pathOptions={{
                  color: marker.malicious > 0 ? "#ff405d" : "#35d69a",
                  weight: 2,
                  fillColor: marker.malicious > 0 ? "#ff405d" : "#35d69a",
                  fillOpacity: 0.9
                }}
              >
                <Tooltip permanent direction="top" offset={[0, -25]}>
                  <strong>{marker.city}</strong>
                  <br />
                  {marker.country}
                  <br />
                  {marker.flows} flows
                  {marker.malicious > 0 && (
                    <>
                      <br />
                      <span style={{ color: "#ff405d" }}>
                        {marker.malicious} malicious
                      </span>
                    </>
                  )}
                </Tooltip>

                <Popup>
                  <div className="attack-popup">
                    <strong>SOURCE LOCATION</strong>
                    <span>City: {marker.city}</span>
                    <span>Country: {marker.country}</span>
                    <span>Total flows: {marker.flows}</span>
                    <span>Malicious flows: {marker.malicious}</span>
                  </div>
                </Popup>
              </CircleMarker>
            ))}

            {/* One route per unique source-destination pair */}
            {mappedRoutes.map(item => (
              <Fragment key={item.key}>

                <Polyline
                  positions={item.path}
                  pathOptions={{
                    color: item.color,
                    weight: Math.min(6, 2.5 + Math.log2(item.flowCount)),
                    opacity: 0.9,
                    dashArray: item.riskLevel === "NORMAL" ? "5 8" : "8 9",
                    lineCap: "round"
                  }}
                />

                <Marker
                  position={item.middle}
                  icon={createArrowIcon(item.bearing, item.color)}
                  interactive={false}
                  keyboard={false}
                />

                <CircleMarker
                  center={item.destination}
                  radius={5}
                  pathOptions={{
                    color: "#45c8ff",
                    weight: 2,
                    fillColor: "#45c8ff",
                    fillOpacity: 0.9
                  }}
                >
                  <Popup>
                    <div className="attack-popup">
                      <strong>{item.riskLevel} RISK CONNECTION</strong>

                      <span>
                        Total flows: {item.flowCount}
                      </span>

                      <span>
                        HIGH: {item.high} · MEDIUM: {item.medium}
                        {" "}· NORMAL: {item.normal}
                      </span>

                      <span>
                        Source: {item.sourceData?.city || "Unknown"},
                        {" "}{item.sourceData?.country || "Unknown"}
                      </span>

                      <span>
                        Source IP: {item.sourceData?.ip || "Unknown"}
                      </span>

                      <span>
                        Destination: {item.destinationData?.city || "Unknown"},
                        {" "}{item.destinationData?.country || "Unknown"}
                      </span>

                      <span>
                        Destination IP: {item.destinationData?.ip || "Unknown"}
                      </span>

                      <span>
                        Maximum attack probability:
                        {" "}{item.maxProbability.toFixed(2)}%
                      </span>
                    </div>
                  </Popup>
                </CircleMarker>

              </Fragment>
            ))}

            {/* THREXIS monitoring station */}
            <Marker
              position={MONITORING_STATION}
              icon={destinationIcon}
            >
              <Tooltip permanent direction="bottom">
                THREXIS Monitoring Station
              </Tooltip>

              <Popup>
                <div className="attack-popup">
                  <strong>THREXIS Monitoring Station</strong>
                  <span>Greater Noida, India</span>
                  <span>Approximate monitoring location</span>
                </div>
              </Popup>
            </Marker>

          </MapContainer>

          {mappedRoutes.length === 0 && (
            <div className="attack-map-empty">
              <Activity size={25} />

              <strong>
                {loading
                  ? "Loading threat intelligence..."
                  : "No mapped network flows"}
              </strong>

              <span>
                {loading
                  ? "Connecting to THREXIS backend"
                  : "Flows with valid source and destination geolocation will appear here."}
              </span>
            </div>
          )}

          {/* Legend */}
          <div className="attack-map-legend">

            <div>
              <span style={{
                display: "inline-block",
                width: "18px",
                height: "3px",
                background: "#ff405d",
                verticalAlign: "middle",
                marginRight: "8px"
              }} />
              HIGH Risk (&gt;90%)
            </div>

            <div>
              <span style={{
                display: "inline-block",
                width: "18px",
                height: "3px",
                background: "#ff9f43",
                verticalAlign: "middle",
                marginRight: "8px"
              }} />
              MEDIUM Risk (&gt;85% to 90%)
            </div>

            <div>
              <span style={{
                display: "inline-block",
                width: "18px",
                height: "3px",
                background: "#35d69a",
                verticalAlign: "middle",
                marginRight: "8px"
              }} />
              NORMAL (≤85%)
            </div>

            <div>
              <Crosshair size={14} style={{ display: "inline", marginRight: "7px" }} />
              Source country / city
            </div>

            <div>
              <span className="legend-destination"></span>
              Destination
            </div>

          </div>

        </div>

        <div className="attack-map-footer">
          <span>
            <Wifi size={14} />
            Monitoring Station: Greater Noida, India
          </span>

          <span>IP geolocation is approximate</span>
        </div>

      </div>

      {/* Country-wise intelligence */}
      <div className="attack-list-panel">

        <div className="attack-list-heading">
          <div>
            <h2>Country-wise Traffic Intelligence</h2>
            <p>
              Source countries identified from geolocated network flows.
            </p>
          </div>
        </div>

        <div className="attack-table-wrap">
          <table className="attack-table">
            <thead>
              <tr>
                <th>Source Country</th>
                <th>Cities</th>
                <th>Total Flows</th>
                <th>HIGH</th>
                <th>MEDIUM</th>
                <th>NORMAL</th>
              </tr>
            </thead>

            <tbody>
              {countrySummary.map(item => (
                <tr key={item.country}>
                  <td className="attack-ip">{item.country}</td>
                  <td>
                    {item.cities.length > 0
                      ? item.cities.join(", ")
                      : "Location unavailable"}
                  </td>
                  <td>{item.flows}</td>
                  <td style={{ color: "#ff405d" }}>{item.high}</td>
                  <td style={{ color: "#ff9f43" }}>{item.medium}</td>
                  <td style={{ color: "#35d69a" }}>{item.normal}</td>
                </tr>
              ))}

              {countrySummary.length === 0 && (
                <tr>
                  <td colSpan="6" className="attack-table-empty">
                    No country-level source information available.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="attack-map-footer">
          <span>Total mapped flows: {mappedFlowCount}</span>
          <span>
            HIGH: {totalHigh} · MEDIUM: {totalMedium} · NORMAL: {totalNormal}
          </span>
        </div>
      </div>

      {/* Malicious origins */}
      <div className="attack-list-panel">

        <div className="attack-list-heading">
          <div>
            <h2>Detected Malicious Origins</h2>
            <p>
              Public IP addresses associated with malicious XGBoost predictions.
            </p>
          </div>

          <div className="attack-search">
            <Search size={16} />

            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search IP, country, ISP..."
            />
          </div>
        </div>

        <div className="attack-table-wrap">
          <table className="attack-table">

            <thead>
              <tr>
                <th>Source IP</th>
                <th>Location</th>
                <th>ISP</th>
                <th>Malicious Flows</th>
                <th>Max Probability</th>
              </tr>
            </thead>

            <tbody>
              {filteredLocations.map(item => (
                <tr key={item.ip}>
                  <td className="attack-ip">{item.ip}</td>

                  <td>
                    {item.flag || "🌐"} {item.city || "Unknown"},
                    {" "}{item.country || "Unknown"}
                  </td>

                  <td>{item.isp || "Unavailable"}</td>

                  <td>
                    {item.malicious_flows ?? item.attack_count ?? 0}
                  </td>

                  <td className="attack-probability">
                    {Number(item.max_attack_probability || 0).toFixed(2)}%
                  </td>
                </tr>
              ))}

              {filteredLocations.length === 0 && (
                <tr>
                  <td colSpan="5" className="attack-table-empty">
                    <div style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: "8px",
                      padding: "24px 12px"
                    }}>
                      <ShieldAlert size={22} />

                      <strong>
                        {search
                          ? "No matching malicious origins"
                          : "No malicious origins detected"}
                      </strong>

                      <span>
                        {search
                          ? "Try another IP, country or ISP."
                          : "No flows currently meet the malicious risk threshold."}
                      </span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>

          </table>
        </div>
      </div>

      <p className="attack-disclaimer">
        Geographic locations are IP-based estimates, not verified attacker
        addresses. Curved lines visualize source-to-destination direction
        and do not represent the actual internet routing path.
      </p>

    </section>
  );
}

export default AttackMap;
