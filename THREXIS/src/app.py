import os
import sys
from collections import deque
import numpy as np
import socket
import ipaddress
import sqlite3
import threading
import json
import urllib.request
import time
from datetime import datetime, timezone
import ast
import psutil
import pandas as pd
import xgboost as xgb
import shap
from ipwhois import IPWhois
from scapy.all import ARP, Ether, srp
from flask import Flask, request, jsonify
from flask_cors import CORS

# Project path
PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from src.network_monitor import NetworkMonitor
from src.packet_monitor import PacketMonitor


# ==========================================
# APPLICATION
# ==========================================

app = Flask(__name__)
CORS(app)

WIFI_INTERFACE = "Wi-Fi"

DATA_DIR = os.path.join(PROJECT_ROOT, "data")
os.makedirs(DATA_DIR, exist_ok=True)

DEVICE_DB = os.path.join(DATA_DIR, "threxis_devices.db")

device_scan_lock = threading.Lock()
OFFLINE_THRESHOLD = 3


def utc_now():
    return datetime.now(timezone.utc).isoformat()


# ==========================================
# NETWORK INTERFACE HELPERS
# ==========================================

def get_interface_details(interface_name):
    interfaces = psutil.net_if_addrs()

    for address in interfaces.get(interface_name, []):
        if address.family == socket.AF_INET:
            if not address.address or not address.netmask:
                continue

            if address.address.startswith("169.254."):
                continue

            return {
                "ip": address.address,
                "netmask": address.netmask
            }

    raise RuntimeError(
        f"IPv4 address or subnet mask not found for {interface_name}"
    )


def get_interface_mac(interface_name):
    for address in psutil.net_if_addrs().get(interface_name, []):
        if address.family == psutil.AF_LINK and address.address:
            mac = address.address.strip().lower()

            if mac and mac != "00:00:00:00:00:00":
                return mac

    return None


def resolve_hostname(ip_address):
    try:
        return socket.gethostbyaddr(ip_address)[0]
    except (socket.herror, socket.gaierror, OSError, socket.timeout):
        return None


try:
    wifi_details = get_interface_details(WIFI_INTERFACE)
    LOCAL_IP = wifi_details["ip"]
except Exception as error:
    print("Wi-Fi detection warning:", error)
    LOCAL_IP = None


# ==========================================
# MONITORS
# ==========================================

network_monitor = NetworkMonitor()

packet_monitor = PacketMonitor(
    interface=WIFI_INTERFACE,
    local_ip=LOCAL_IP
)


# ==========================================
# MACHINE LEARNING MODEL
# ==========================================

model_path = os.path.join(
    PROJECT_ROOT,
    "models",
    "threxis_xgboost.json"
)

model = xgb.XGBClassifier()
model.load_model(model_path)

explainer = shap.TreeExplainer(model)


# ==========================================
# THREXIS LIVE DETECTION ENGINE
# ==========================================

detection_lock = threading.Lock()

detection_events = deque(maxlen=500)

# ==========================================
# ATTACK MAP GEOLOCATION CACHE
# ==========================================

geolocation_cache = {}
geolocation_lock = threading.Lock()



detection_stats = {
    "processed_flows": 0,
    "malicious_flows": 0,
    "benign_flows": 0,
    "high_risk_flows": 0,
    "medium_risk_flows": 0,
    "low_risk_flows": 0,
    "detection_errors": 0
}


# ==========================================
# SQLITE DEVICE INVENTORY
# ==========================================

def get_db():
    connection = sqlite3.connect(DEVICE_DB, timeout=15)
    connection.row_factory = sqlite3.Row
    return connection


def init_device_db():
    connection = get_db()

    try:
        connection.executescript("""
            CREATE TABLE IF NOT EXISTS devices (
                device_id TEXT PRIMARY KEY,
                ip TEXT NOT NULL,
                mac TEXT,
                hostname TEXT,
                network TEXT,
                first_seen TEXT NOT NULL,
                last_seen TEXT NOT NULL,
                missed_scans INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'online',
                trusted INTEGER NOT NULL DEFAULT 0,
                is_local_device INTEGER NOT NULL DEFAULT 0,
                is_new INTEGER NOT NULL DEFAULT 1,
                scan_count INTEGER NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS scan_runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                interface TEXT NOT NULL,
                local_ip TEXT NOT NULL,
                network TEXT NOT NULL,
                total_devices INTEGER NOT NULL,
                duration REAL NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS device_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                device_id TEXT NOT NULL,
                event_type TEXT NOT NULL,
                message TEXT NOT NULL,
                ip TEXT,
                mac TEXT,
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_devices_network
            ON devices(network);

            CREATE INDEX IF NOT EXISTS idx_events_created
            ON device_events(created_at);
        """)

        connection.commit()
    finally:
        connection.close()


def device_identity(device):
    mac = (device.get("mac") or "").strip().lower()

    if mac and mac != "unavailable":
        return f"mac:{mac}"

    return f"ip:{device['ip']}"


def add_device_event(connection, device_id, event_type, message, device):
    connection.execute("""
        INSERT INTO device_events (
            device_id, event_type, message, ip, mac, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?)
    """, (
        device_id,
        event_type,
        message,
        device.get("ip"),
        device.get("mac"),
        utc_now()
    ))


def row_to_device(row):
    device = dict(row)

    device["trusted"] = bool(device["trusted"])
    device["is_local_device"] = bool(device["is_local_device"])
    device["is_new"] = bool(device["is_new"])

    return device


def get_all_devices():
    connection = get_db()

    try:
        rows = connection.execute("""
            SELECT * FROM devices
            ORDER BY
                CASE status
                    WHEN 'online' THEN 0
                    WHEN 'unconfirmed' THEN 1
                    ELSE 2
                END,
                ip
        """).fetchall()

        return [row_to_device(row) for row in rows]
    finally:
        connection.close()


def save_successful_scan(devices, network, interface, local_ip, duration):
    """
    Persist a completed scan.

    Only devices belonging to the scanned subnet are marked as missed.
    Failed scans never update historical status.
    """

    now = utc_now()
    detected_ids = set()

    connection = get_db()

    try:
        with connection:
            for device in devices:
                device_id = device_identity(device)
                detected_ids.add(device_id)

                existing = connection.execute(
                    "SELECT * FROM devices WHERE device_id = ?",
                    (device_id,)
                ).fetchone()

                if existing is None:
                    connection.execute("""
                        INSERT INTO devices (
                            device_id, ip, mac, hostname, network,
                            first_seen, last_seen, missed_scans,
                            status, trusted, is_local_device,
                            is_new, scan_count
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'online',
                                0, ?, 1, 1)
                    """, (
                        device_id,
                        device["ip"],
                        device.get("mac"),
                        device.get("hostname"),
                        str(network),
                        now,
                        now,
                        int(device.get("is_local_device", False))
                    ))

                    add_device_event(
                        connection,
                        device_id,
                        "new_device",
                        "New device discovered on the local network",
                        device
                    )

                else:
                    old_ip = existing["ip"]
                    old_status = existing["status"]

                    if old_ip != device["ip"]:
                        add_device_event(
                            connection,
                            device_id,
                            "ip_changed",
                            f"Device IP changed from {old_ip} to {device['ip']}",
                            device
                        )

                    if old_status != "online":
                        add_device_event(
                            connection,
                            device_id,
                            "device_online",
                            "Device responded to network discovery",
                            device
                        )

                    connection.execute("""
                        UPDATE devices
                        SET ip = ?,
                            mac = ?,
                            hostname = COALESCE(?, hostname),
                            network = ?,
                            last_seen = ?,
                            missed_scans = 0,
                            status = 'online',
                            is_local_device = ?,
                            scan_count = scan_count + 1
                        WHERE device_id = ?
                    """, (
                        device["ip"],
                        device.get("mac"),
                        device.get("hostname"),
                        str(network),
                        now,
                        int(device.get("is_local_device", False)),
                        device_id
                    ))

            # Update only previously known devices in this subnet.
            previous_rows = connection.execute("""
                SELECT * FROM devices
                WHERE network = ?
            """, (str(network),)).fetchall()

            for previous in previous_rows:
                device_id = previous["device_id"]

                if device_id in detected_ids:
                    continue

                missed = previous["missed_scans"] + 1

                if missed >= OFFLINE_THRESHOLD:
                    new_status = "offline"
                else:
                    new_status = "unconfirmed"

                if new_status != previous["status"]:
                    event_device = {
                        "ip": previous["ip"],
                        "mac": previous["mac"]
                    }

                    add_device_event(
                        connection,
                        device_id,
                        f"device_{new_status}",
                        f"Device is now {new_status} after {missed} missed scans",
                        event_device
                    )

                connection.execute("""
                    UPDATE devices
                    SET missed_scans = ?,
                        status = ?
                    WHERE device_id = ?
                """, (missed, new_status, device_id))

            connection.execute("""
                INSERT INTO scan_runs (
                    interface, local_ip, network,
                    total_devices, duration, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?)
            """, (
                interface,
                local_ip,
                str(network),
                len(devices),
                duration,
                now
            ))

    finally:
        connection.close()


# Create database and tables when backend starts.
init_device_db()


# ==========================================
# HEALTH CHECK
# ==========================================

@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({
        "status": "online",
        "project": "THREXIS",
        "model": "XGBoost",
        "packet_monitor": "ready",
        "device_inventory": "ready"
    })


# ==========================================
# NETWORK STATISTICS
# ==========================================

@app.route("/api/network/stats", methods=["GET"])
def network_stats():
    return jsonify({
        "status": "success",
        "network": network_monitor.get_stats()
    })


# ==========================================
# NETWORK CONNECTIONS
# ==========================================

@app.route("/api/network/connections", methods=["GET"])
def network_connections():
    connections = network_monitor.get_connections()

    if isinstance(connections, dict) and "error" in connections:
        return jsonify({
            "status": "error",
            "message": connections["error"]
        }), 403

    return jsonify({
        "status": "success",
        "total_connections": len(connections),
        "connections": connections
    })


# ==========================================
# AI PREDICTION
# ==========================================

@app.route("/api/predict", methods=["POST"])
def predict():
    data = request.get_json(silent=True)

    if not data:
        return jsonify({
            "error": "No input data provided"
        }), 400

    try:
        features = pd.DataFrame([data])
        features = features[model.feature_names_in_]
        features = features.astype("float32")

        prediction = int(model.predict(features)[0])
        probabilities = model.predict_proba(features)[0]

        shap_values = explainer.shap_values(features)[0]

        importance = pd.DataFrame({
            "feature": features.columns,
            "impact": shap_values
        })

        importance["absolute_impact"] = importance["impact"].abs()

        top_features = importance.sort_values(
            "absolute_impact",
            ascending=False
        ).head(5)

        return jsonify({
            "prediction": "MALICIOUS" if prediction == 1 else "BENIGN",
            "attack_probability": round(float(probabilities[1]) * 100, 2),
            "benign_probability": round(float(probabilities[0]) * 100, 2),
            "explanation": top_features.to_dict(orient="records")
        })

    except Exception as error:
        return jsonify({
            "error": str(error)
        }), 400


# ==========================================
# LIVE XGBOOST + SHAP DETECTION WORKER
# ==========================================

def process_completed_flow(flow):

    feature_data = flow["features"]

    # Keep exact training feature order
    feature_names = list(model.feature_names_in_)

    missing = [
        name for name in feature_names
        if name not in feature_data
    ]

    if missing:
        raise ValueError(f"Missing model features: {missing}")

    features = pd.DataFrame(
        [[feature_data[name] for name in feature_names]],
        columns=feature_names
    ).astype("float32")

    # Reject invalid feature values
    if not np.isfinite(features.to_numpy()).all():
        raise ValueError("NaN or Infinity detected in flow features")

    # XGBoost prediction
    raw_prediction = int(model.predict(features)[0])
    probabilities = model.predict_proba(features)[0]

    attack_probability = round(float(probabilities[1]) * 100, 2)
    benign_probability = round(float(probabilities[0]) * 100, 2)


    # Risk classification based on attack probability
    if attack_probability > 90:
        risk_level = "HIGH"
    elif attack_probability > 85:
        risk_level = "MEDIUM"
    else:
        risk_level = "NORMAL"

    # Only MEDIUM and HIGH events count as malicious
    is_malicious = attack_probability > 85

    # SHAP explanation
    shap_values = explainer.shap_values(features)

    if isinstance(shap_values, list):
        shap_values = shap_values[1]

    shap_values = np.asarray(shap_values)

    if shap_values.ndim == 3:
        shap_values = shap_values[0, :, -1]
    elif shap_values.ndim == 2:
        shap_values = shap_values[0]

    importance = pd.DataFrame({
        "feature": feature_names,
        "impact": shap_values
    })

    importance["absolute_impact"] = importance["impact"].abs()

    top_features = importance.sort_values(
        "absolute_impact",
        ascending=False
    ).head(5)

    return {
        "timestamp": utc_now(),
        "flow_id": flow["flow_id"],
        "source": str(flow["source"]),
        "destination": str(flow["destination"]),
        "protocol": flow["protocol"],
        "model_prediction": "MALICIOUS" if raw_prediction == 1 else "BENIGN",
        "prediction": "MALICIOUS" if is_malicious else "BENIGN",
        "risk_level": risk_level,
        "attack_probability": attack_probability,
        "benign_probability": benign_probability,
        "explanation": top_features.to_dict(orient="records")
    }


def detection_worker():

    print("THREXIS Detection Worker Started")

    while True:

        try:
            completed_flows = packet_monitor.get_completed_flow_features()

            for flow in completed_flows:

                try:
                    result = process_completed_flow(flow)

                    with detection_lock:
                        detection_events.appendleft(result)

                        detection_stats["processed_flows"] += 1

                        if result["risk_level"] == "HIGH":
                            detection_stats["high_risk_flows"] += 1
                            detection_stats["malicious_flows"] += 1

                        elif result["risk_level"] == "MEDIUM":
                            detection_stats["medium_risk_flows"] += 1
                            detection_stats["malicious_flows"] += 1

                        else:
                            detection_stats["low_risk_flows"] += 1
                            detection_stats["benign_flows"] += 1

                    print(
                        "FLOW DETECTED:",
                        result["risk_level"],
                        f"({result['attack_probability']}%)",
                        result["source"],
                        "->",
                        result["destination"]
                    )

                except Exception as error:

                    with detection_lock:
                        detection_stats["detection_errors"] += 1

                    print("FLOW DETECTION ERROR:", str(error))

        except Exception as error:
            print("DETECTION WORKER ERROR:", str(error))

        time.sleep(1)

# ==========================================
# THREAT DETECTION API
# ==========================================

@app.route("/api/threat-detection", methods=["GET"])
def get_threat_detections():

    with detection_lock:
        events = list(detection_events)

    return jsonify({
        "status": "success",
        "total": len(events),
        "events": events
    })


@app.route("/api/threat-detection/stats", methods=["GET"])
def get_threat_detection_stats():

    with detection_lock:
        stats = detection_stats.copy()

    return jsonify({
        "status": "success",

        "processed_flows": stats["processed_flows"],
        "malicious_flows": stats["malicious_flows"],
        "benign_flows": stats["benign_flows"],

        "high_risk_flows": stats["high_risk_flows"],
        "medium_risk_flows": stats["medium_risk_flows"],
        "low_risk_flows": stats["low_risk_flows"],

        "detection_errors": stats["detection_errors"]
    })


# ==========================================
# SECURITY ALERTS API
# ==========================================

@app.route("/api/security-alerts", methods=["GET"])
def get_security_alerts():

    with detection_lock:
        alerts = [
            event for event in detection_events
            if event["prediction"] == "MALICIOUS"
        ]

    return jsonify({
        "status": "success",
        "total_alerts": len(alerts),
        "alerts": alerts
    })




# ==========================================
# ATTACK MAP GEOLOCATION HELPERS
# ==========================================

def extract_source_ip(endpoint):
    try:
        if isinstance(endpoint, (tuple, list)):
            raw_ip = endpoint[0]
        else:
            raw_ip = str(endpoint).strip()

            if raw_ip.startswith("("):
                parsed = ast.literal_eval(raw_ip)

                if isinstance(parsed, (tuple, list)):
                    raw_ip = parsed[0]

        return str(ipaddress.ip_address(str(raw_ip)))

    except (ValueError, SyntaxError, TypeError, IndexError):
        return None




def get_ip_geolocation(ip):

    with geolocation_lock:
        if ip in geolocation_cache:
            return geolocation_cache[ip]

    try:
        # ipwho.is provides approximate IP-based geographic information.
        url = f"https://ipwho.is/{ip}"

        with urllib.request.urlopen(url, timeout=5) as response:
            result = json.loads(response.read().decode("utf-8"))

        if not result.get("success"):
            raise ValueError(result.get("message", "Lookup unsuccessful"))

        latitude = float(result["latitude"])
        longitude = float(result["longitude"])

        if not (
            np.isfinite(latitude)
            and np.isfinite(longitude)
            and -90 <= latitude <= 90
            and -180 <= longitude <= 180
        ):
            raise ValueError("Invalid coordinates")

        connection = result.get("connection") or {}
        flag = result.get("flag") or {}

        location = {
            "ip": ip,
            "country": result.get("country"),
            "country_code": result.get("country_code"),
            "region": result.get("region"),
            "city": result.get("city"),
            "latitude": latitude,
            "longitude": longitude,
            "isp": connection.get("isp"),
            "asn": connection.get("asn"),
            "flag": flag.get("emoji"),
            "status": "mapped"
        }

    except Exception as error:
        print(f"GEOLOCATION ERROR ({ip}): {error}")

        location = {
            "ip": ip,
            "country": None,
            "city": None,
            "latitude": None,
            "longitude": None,
            "status": "unavailable"
        }

    with geolocation_lock:
        geolocation_cache[ip] = location

    return location



# ==========================================
# ATTACK ORIGIN MAP API
# HIGH + MEDIUM + LOW RISK NETWORK FLOWS
# ==========================================


@app.route("/api/attack-map", methods=["GET"])
def get_attack_map_data():

    with detection_lock:
        events = list(detection_events)

    local_ip = LOCAL_IP or getattr(packet_monitor, "local_ip", None)

    try:
        local_ip = str(ipaddress.ip_address(local_ip))
    except (ValueError, TypeError):
        local_ip = None

    destination_station = {
        "name": "THREXIS Monitoring Station",
        "city": "Greater Noida",
        "country": "India",
        "latitude": 28.4744,
        "longitude": 77.504,
        "ip": local_ip,
        "status": "mapped"
    }

    routes = []
    location_summary = {}
    unmapped_public_ips = set()

    private_ip_events = 0
    invalid_ip_events = 0
    skipped_routes = 0

    total_high = 0
    total_medium = 0
    total_low = 0

    for event in events:

        try:
            attack_probability = float(
                event.get("attack_probability", 0)
            )
        except (ValueError, TypeError):
            attack_probability = 0.0

        attack_probability = max(
            0.0,
            min(100.0, attack_probability)
        )

        if attack_probability >= 90:
            risk_level = "HIGH"
            prediction = "MALICIOUS"
            route_color = "#ff3b4f"
            total_high += 1

        elif attack_probability >= 85:
            risk_level = "MEDIUM"
            prediction = "MALICIOUS"
            route_color = "#ff9f43"
            total_medium += 1

        else:
            risk_level = "NORMAL"
            prediction = "BENIGN"
            route_color = "#20c997"
            total_low += 1

        source_ip = extract_source_ip(event.get("source"))
        destination_ip = extract_source_ip(event.get("destination"))

        if not source_ip or not destination_ip:
            invalid_ip_events += 1
            skipped_routes += 1
            continue

        try:
            source_address = ipaddress.ip_address(source_ip)
            destination_address = ipaddress.ip_address(destination_ip)

        except ValueError:
            invalid_ip_events += 1
            skipped_routes += 1
            continue

        source_public = source_address.is_global
        destination_public = destination_address.is_global

        source_is_local = source_ip == local_ip
        destination_is_local = destination_ip == local_ip

        if not source_public:
            private_ip_events += 1

        if not destination_public:
            private_ip_events += 1

        # Do not map reserved addresses such as DHCP broadcast.
        source_valid_private = (
            source_is_local or source_address.is_private
        )

        destination_valid_private = (
            destination_is_local or destination_address.is_private
        )

        if not source_public and not source_valid_private:
            skipped_routes += 1
            continue

        if not destination_public and not destination_valid_private:
            skipped_routes += 1
            continue

        # Resolve source endpoint.
        if source_is_local or (
            not source_public and source_valid_private
        ):
            source_location = destination_station.copy()
            source_location["ip"] = source_ip

            if not source_is_local:
                source_location["name"] = "Local Network (approx.)"

        elif source_public:
            source_location = get_ip_geolocation(source_ip)

        else:
            source_location = None

        # Resolve destination endpoint.
        if destination_is_local or (
            not destination_public and destination_valid_private
        ):
            destination_location = destination_station.copy()
            destination_location["ip"] = destination_ip

            if not destination_is_local:
                destination_location["name"] = "Local Network (approx.)"

        elif destination_public:
            destination_location = get_ip_geolocation(destination_ip)

        else:
            destination_location = None

        # Track public IPs that could not be mapped.
        if source_public and (
            not source_location
            or source_location.get("status") != "mapped"
        ):
            unmapped_public_ips.add(source_ip)

        if destination_public and (
            not destination_location
            or destination_location.get("status") != "mapped"
        ):
            unmapped_public_ips.add(destination_ip)

        if (
            not source_location
            or not destination_location
            or source_location.get("status") != "mapped"
            or destination_location.get("status") != "mapped"
        ):
            skipped_routes += 1
            continue

        try:
            source_lat = float(source_location["latitude"])
            source_lon = float(source_location["longitude"])

            destination_lat = float(destination_location["latitude"])
            destination_lon = float(destination_location["longitude"])

            coordinates = [
                source_lat,
                source_lon,
                destination_lat,
                destination_lon
            ]

            if not all(np.isfinite(value) for value in coordinates):
                raise ValueError("Invalid coordinates")

            if not (
                -90 <= source_lat <= 90
                and -180 <= source_lon <= 180
                and -90 <= destination_lat <= 90
                and -180 <= destination_lon <= 180
            ):
                raise ValueError("Coordinates out of range")

        except (ValueError, TypeError, KeyError):
            skipped_routes += 1
            continue

        # Valid geographic route for the frontend map.
        routes.append({
            "flow_id": event.get("flow_id"),
            "timestamp": event.get("timestamp"),
            "prediction": prediction,
            "risk_level": risk_level,
            "attack_probability": attack_probability,
            "benign_probability": event.get("benign_probability", 0),
            "color": route_color,
            "source": source_location,
            "destination": destination_location
        })

        # Build public IP summary independently.
        for endpoint, is_public in [
            (source_location, source_public),
            (destination_location, destination_public)
        ]:

            if not is_public or not endpoint.get("ip"):
                continue

            ip = endpoint["ip"]

            if ip not in location_summary:
                location_summary[ip] = {
                    **endpoint,
                    "benign_flows": 0,
                    "malicious_flows": 0,
                    "high_risk_flows": 0,
                    "medium_risk_flows": 0,
                    "low_risk_flows": 0,
                    "attack_count": 0,
                    "max_attack_probability": 0
                }

            summary = location_summary[ip]

            if risk_level == "HIGH":
                summary["high_risk_flows"] += 1
                summary["malicious_flows"] += 1
                summary["attack_count"] += 1

            elif risk_level == "MEDIUM":
                summary["medium_risk_flows"] += 1
                summary["malicious_flows"] += 1
                summary["attack_count"] += 1

            else:
                summary["low_risk_flows"] += 1
                summary["benign_flows"] += 1

            summary["max_attack_probability"] = max(
                summary["max_attack_probability"],
                attack_probability
            )

    locations = sorted(
        location_summary.values(),
        key=lambda item: item["malicious_flows"],
        reverse=True
    )

    total_malicious = total_high + total_medium

    return jsonify({
        "status": "success",
        "total_flows": len(events),
        "total_malicious_events": total_malicious,
        "total_benign_events": total_low,
        "total_high_risk": total_high,
        "total_medium_risk": total_medium,
        "total_low_risk": total_low,
        "unique_public_ips": len(
            set(location_summary.keys()) | unmapped_public_ips
        ),
        "mapped_ips": len(location_summary),
        "unmapped_ips": len(unmapped_public_ips),
        "private_ip_events": private_ip_events,
        "invalid_ip_events": invalid_ip_events,
        "skipped_routes": skipped_routes,
        "routes": routes,
        "locations": locations
    })


# ==========================================
# ATTACK ORIGIN MAP API - BENIGN + MALICIOUS
# ==========================================

# ==========================================
# PACKET CAPTURE
# ==========================================

@app.route("/api/packets/start", methods=["POST"])
def start_packet_capture():
    result = packet_monitor.start()

    status_code = (
        200 if result.get("status") in ("started", "already_running")
        else 500
    )

    return jsonify(result), status_code


@app.route("/api/packets/stop", methods=["POST"])
def stop_packet_capture():
    return jsonify(packet_monitor.stop())


@app.route("/api/packets", methods=["GET"])
@app.route("/api/packets/live", methods=["GET"])
def get_packet_data():
    return jsonify({
        "status": "success",
        "data": packet_monitor.get_snapshot()
    })


# ==========================================
# DEVICE INVENTORY API
# ==========================================

@app.route("/api/network/devices", methods=["GET"])
def get_device_inventory():
    devices = get_all_devices()

    return jsonify({
        "status": "success",
        "total_devices": len(devices),
        "devices": devices
    })


# ==========================================
# DEVICE SCAN HISTORY API
# ==========================================

@app.route("/api/network/devices/history", methods=["GET"])
def get_device_history():
    try:
        limit = int(request.args.get("limit", 100))
        limit = max(1, min(limit, 500))
    except ValueError:
        limit = 100

    connection = get_db()

    try:
        rows = connection.execute("""
            SELECT * FROM device_events
            ORDER BY id DESC
            LIMIT ?
        """, (limit,)).fetchall()

        return jsonify({
            "status": "success",
            "events": [dict(row) for row in rows]
        })
    finally:
        connection.close()


# ==========================================
# TRUST MANAGEMENT
# ==========================================

@app.route(
    "/api/network/devices/<path:device_id>/trust",
    methods=["PATCH"]
)
def update_device_trust(device_id):
    data = request.get_json(silent=True) or {}

    if not isinstance(data.get("trusted"), bool):
        return jsonify({
            "status": "error",
            "message": "A boolean 'trusted' value is required."
        }), 400

    connection = get_db()

    try:
        with connection:
            device = connection.execute(
                "SELECT * FROM devices WHERE device_id = ?",
                (device_id,)
            ).fetchone()

            if device is None:
                return jsonify({
                    "status": "error",
                    "message": "Device not found."
                }), 404

            if device["is_local_device"]:
                return jsonify({
                    "status": "error",
                    "message": "The monitoring computer cannot be changed here."
                }), 400

            trusted = data["trusted"]

            connection.execute("""
                UPDATE devices
                SET trusted = ?
                WHERE device_id = ?
            """, (int(trusted), device_id))

            add_device_event(
                connection,
                device_id,
                "trust_changed",
                "Device marked as trusted" if trusted
                else "Trusted status removed",
                {
                    "ip": device["ip"],
                    "mac": device["mac"]
                }
            )

        return jsonify({
            "status": "success",
            "device_id": device_id,
            "trusted": trusted
        })
    finally:
        connection.close()


# ==========================================
# ACKNOWLEDGE NEW DEVICE
# ==========================================

@app.route(
    "/api/network/devices/<path:device_id>/acknowledge",
    methods=["PATCH"]
)
def acknowledge_device(device_id):
    connection = get_db()

    try:
        with connection:
            cursor = connection.execute("""
                UPDATE devices
                SET is_new = 0
                WHERE device_id = ?
            """, (device_id,))

            if cursor.rowcount == 0:
                return jsonify({
                    "status": "error",
                    "message": "Device not found."
                }), 404

        return jsonify({
            "status": "success",
            "device_id": device_id,
            "is_new": False
        })
    finally:
        connection.close()


# ==========================================
# NETWORK DEVICE DISCOVERY
# ==========================================

@app.route("/api/network/devices/scan", methods=["POST"])
def scan_network_devices():

    if not device_scan_lock.acquire(blocking=False):
        return jsonify({
            "status": "busy",
            "message": "A network scan is already running. Please wait."
        }), 409

    start_time = time.perf_counter()

    try:
        interface = packet_monitor.interface
        interface_details = get_interface_details(interface)

        local_ip = interface_details["ip"]
        netmask = interface_details["netmask"]

        network = ipaddress.ip_interface(
            f"{local_ip}/{netmask}"
        ).network

        if network.num_addresses > 1024:
            return jsonify({
                "status": "error",
                "message": (
                    f"Network {network} is too large. "
                    "Only subnets with up to 1024 addresses are supported."
                )
            }), 400

        local_mac = get_interface_mac(interface)
        targets = [str(ip) for ip in network.hosts()]

        devices_by_ip = {}

        print("\n========== THREXIS NETWORK SCAN ==========")
        print("Interface:", interface)
        print("Local IP:", local_ip)
        print("Subnet:", network)

        for scan_round in range(1, 3):
            print(f"Starting ARP discovery pass {scan_round}/2")

            packet = (
                Ether(dst="ff:ff:ff:ff:ff:ff")
                / ARP(pdst=targets)
            )

            answered, unanswered = srp(
                packet,
                iface=interface,
                timeout=3,
                retry=1,
                verbose=False
            )

            valid_responses = 0

            for sent, received in answered:
                device_ip = received.psrc
                device_mac = received.hwsrc.lower()

                try:
                    if ipaddress.ip_address(device_ip) not in network:
                        continue
                except ValueError:
                    continue

                devices_by_ip[device_ip] = {
                    "ip": device_ip,
                    "mac": device_mac,
                    "hostname": None,
                    "is_local_device": device_ip == local_ip
                }

                valid_responses += 1

                print("ARP RESPONSE:", device_ip, device_mac)

            print(
                f"Pass {scan_round}: "
                f"{valid_responses} valid responses"
            )

        # Always include the monitoring computer.
        devices_by_ip[local_ip] = {
            "ip": local_ip,
            "mac": local_mac,
            "hostname": socket.gethostname(),
            "is_local_device": True
        }

        # Resolve hostnames for other discovered devices.
        for device in devices_by_ip.values():
            if not device["is_local_device"]:
                device["hostname"] = resolve_hostname(device["ip"])

        devices = sorted(
            devices_by_ip.values(),
            key=lambda item: ipaddress.ip_address(item["ip"])
        )

        duration = round(time.perf_counter() - start_time, 2)

        # Persist only after the entire discovery process succeeds.
        save_successful_scan(
            devices=devices,
            network=network,
            interface=interface,
            local_ip=local_ip,
            duration=duration
        )

        inventory = get_all_devices()

        print("Discovered devices:", len(devices))
        print("Scan duration:", duration, "seconds")
        print("==========================================\n")

        return jsonify({
            "status": "success",
            "interface": interface,
            "local_ip": local_ip,
            "network": str(network),
            "total_devices": len(devices),
            "scan_duration": duration,
            "scan_passes": 2,
            "devices": inventory
        })

    except Exception as error:
        print("DEVICE SCAN ERROR:", repr(error))

        return jsonify({
            "status": "error",
            "message": str(error),
            "error_type": type(error).__name__
        }), 500

    finally:
        device_scan_lock.release()


# ==========================================
# APPLICATION START
# ==========================================

if __name__ == "__main__":

    print("\n================================")
    print("          THREXIS")
    print("================================")
    print("Wi-Fi Interface:", WIFI_INTERFACE)
    print("Local IP:", LOCAL_IP or "Detected during scan")
    print("Model: XGBoost")
    print("Device DB:", DEVICE_DB)
    print("Server: http://127.0.0.1:5000")
    print("================================\n")

    detection_thread = threading.Thread(
        target=detection_worker,
        daemon=True
    )

    detection_thread.start()

    app.run(
        host="127.0.0.1",
        port=5000,
        debug=False,
        use_reloader=False,
        threaded=True
    )
