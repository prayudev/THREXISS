
from collections import deque
from datetime import datetime
from threading import Lock

from scapy.all import AsyncSniffer, IP, TCP, UDP, ICMP

from src.flow_engine import FlowEngine
from src.cicids_features import extract_features


class PacketMonitor:

    def __init__(self, interface="Wi-Fi", local_ip="192.168.1.139"):
        self.interface = interface
        self.local_ip = local_ip

        self.lock = Lock()
        self.sniffer = None

        self.total_packets = 0

        self.protocol_counts = {
            "TCP": 0,
            "UDP": 0,
            "ICMP": 0,
            "OTHER": 0
        }

        self.recent_packets = deque(maxlen=100)
        self.last_error = None

        # Initialize live flow engine
        self.flow_engine = FlowEngine()

    def process_packet(self, packet):

        if IP not in packet:
            return

        # Forward packet to Flow Engine
        try:
            self.flow_engine.process_packet(packet)

        except Exception as error:
            with self.lock:
                self.last_error = f"Flow Engine Error: {str(error)}"

        ip_layer = packet[IP]

        protocol = "OTHER"
        src_port = None
        dst_port = None
        tcp_flags = None

        if TCP in packet:
            protocol = "TCP"
            src_port = packet[TCP].sport
            dst_port = packet[TCP].dport
            tcp_flags = str(packet[TCP].flags)

        elif UDP in packet:
            protocol = "UDP"
            src_port = packet[UDP].sport
            dst_port = packet[UDP].dport

        elif ICMP in packet:
            protocol = "ICMP"

        packet_data = {
            "timestamp": datetime.now().strftime("%H:%M:%S"),
            "source_ip": ip_layer.src,
            "destination_ip": ip_layer.dst,
            "protocol": protocol,
            "source_port": src_port,
            "destination_port": dst_port,
            "tcp_flags": tcp_flags,
            "packet_size": len(packet)
        }

        with self.lock:
            self.total_packets += 1
            self.protocol_counts[protocol] += 1
            self.recent_packets.appendleft(packet_data)

    def start(self):

        if self.sniffer and self.sniffer.running:
            return {"status": "already_running"}

        try:
            self.last_error = None

            self.sniffer = AsyncSniffer(
                iface=self.interface,
                filter="ip",
                prn=self.process_packet,
                store=False
            )

            self.sniffer.start()

            return {"status": "started"}

        except Exception as error:
            self.last_error = str(error)

            return {
                "status": "error",
                "message": self.last_error
            }

    def stop(self):

        if self.sniffer and self.sniffer.running:
            self.sniffer.stop(join=True)

        return {"status": "stopped"}

    def get_completed_flow_features(self):

        # Expire idle TCP/UDP flows even when no new packet arrives
        try:
            self.flow_engine.expire_idle_flows()

        except Exception as error:
            with self.lock:
                self.last_error = f"Flow Expiration Error: {str(error)}"

        completed_flows = self.flow_engine.drain_completed()

        results = []

        for flow in completed_flows:

            try:
                features = extract_features(flow)

                results.append({
                    "flow_id": flow["flow_id"],
                    "source": flow["source"],
                    "destination": flow["destination"],
                    "protocol": flow["protocol"],
                    "features": features
                })

            except Exception as error:
                with self.lock:
                    self.last_error = (
                        f"Feature Extraction Error: {str(error)}"
                    )

        return results

    def get_snapshot(self):

        with self.lock:
            snapshot = {
                "capture_running": bool(
                    self.sniffer and self.sniffer.running
                ),
                "interface": self.interface,
                "local_ip": self.local_ip,
                "total_packets": self.total_packets,
                "protocol_counts": self.protocol_counts.copy(),
                "recent_packets": list(self.recent_packets),
                "error": self.last_error
            }

        # Include live flow statistics
        snapshot["flow_stats"] = self.flow_engine.get_snapshot()

        return snapshot
