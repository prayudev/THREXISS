
from collections import deque
from threading import Lock
import time

from scapy.all import IP, TCP, UDP


class FlowEngine:
    """
    Groups TCP and UDP packets into bidirectional flows.
    Tracks packet counts and flow completion reasons.
    """

    TCP_FLOW_TIMEOUT = 30
    UDP_FLOW_TIMEOUT = 5

    MAX_ACTIVE_FLOWS = 5000
    MAX_PACKETS_PER_FLOW = 2000

    def __init__(self, max_completed=500):
        self.lock = Lock()
        self.active_flows = {}
        self.completed_flows = deque(maxlen=max_completed)

        # Flow counters
        self.total_flows = 0
        self.completed_flow_count = 0

        # Packet counters
        self.total_packets_received = 0
        self.tcp_packets_received = 0
        self.udp_packets_received = 0
        self.unsupported_packets = 0

        # Completion reason counters
        self.timeout_completed_flows = 0
        self.packet_limit_completed_flows = 0
        self.tcp_close_completed_flows = 0
        self.capacity_completed_flows = 0

    def process_packet(self, packet):
        if IP not in packet:
            return

        ip = packet[IP]

        if TCP in packet:
            transport = packet[TCP]
            protocol = 6
            src_port = int(transport.sport)
            dst_port = int(transport.dport)
            flags = int(transport.flags)
            window = int(transport.window)
            transport_header = int(transport.dataofs or 5) * 4

        elif UDP in packet:
            transport = packet[UDP]
            protocol = 17
            src_port = int(transport.sport)
            dst_port = int(transport.dport)
            flags = 0
            window = 0
            transport_header = 8

        else:
            with self.lock:
                self.unsupported_packets += 1
            return

        timestamp = float(packet.time)
        packet_length = int(ip.len) if ip.len else len(ip)

        ip_header = int(ip.ihl or 5) * 4
        header_length = ip_header + transport_header

        payload_length = max(
            0, packet_length - header_length
        )

        source = (ip.src, src_port)
        destination = (ip.dst, dst_port)

        endpoints = sorted([source, destination])
        flow_key = (endpoints[0], endpoints[1], protocol)

        with self.lock:

            self.total_packets_received += 1

            if protocol == 6:
                self.tcp_packets_received += 1
            else:
                self.udp_packets_received += 1

            self._expire_old_flows(timestamp)

            flow = self.active_flows.get(flow_key)

            if flow is None:

                if len(self.active_flows) >= self.MAX_ACTIVE_FLOWS:
                    oldest_key = min(
                        self.active_flows,
                        key=lambda key: self.active_flows[key]["last_seen"]
                    )
                    self._complete_flow(
                        oldest_key, reason="capacity"
                    )

                flow = {
                    "flow_id": str(flow_key),
                    "source": source,
                    "destination": destination,
                    "protocol": protocol,
                    "start_time": timestamp,
                    "last_seen": timestamp,
                    "forward": [],
                    "backward": [],
                    "fin_directions": set(),
                }

                self.active_flows[flow_key] = flow
                self.total_flows += 1

            direction = (
                "forward"
                if source == flow["source"]
                else "backward"
            )

            flow[direction].append({
                "timestamp": timestamp,
                "length": packet_length,
                "header_length": header_length,
                "payload_length": payload_length,
                "tcp_flags": flags,
                "window": window,
            })

            flow["last_seen"] = timestamp

            if protocol == 6:

                if flags & 0x04:
                    self._complete_flow(
                        flow_key, reason="tcp_close"
                    )

                elif flags & 0x01:
                    flow["fin_directions"].add(direction)

                    if len(flow["fin_directions"]) == 2:
                        self._complete_flow(
                            flow_key, reason="tcp_close"
                        )

            current_flow = self.active_flows.get(flow_key)

            if current_flow is not None:
                packet_count = (
                    len(current_flow["forward"])
                    + len(current_flow["backward"])
                )

                if packet_count >= self.MAX_PACKETS_PER_FLOW:
                    self._complete_flow(
                        flow_key, reason="packet_limit"
                    )

    def _complete_flow(self, flow_key, reason="timeout"):
        flow = self.active_flows.pop(flow_key, None)

        if flow is None:
            return

        self.completed_flows.append(flow)
        self.completed_flow_count += 1

        if reason == "timeout":
            self.timeout_completed_flows += 1

        elif reason == "packet_limit":
            self.packet_limit_completed_flows += 1

        elif reason == "tcp_close":
            self.tcp_close_completed_flows += 1

        elif reason == "capacity":
            self.capacity_completed_flows += 1

    def _expire_old_flows(self, current_time):

        expired = []

        for key, flow in self.active_flows.items():

            timeout = (
                self.UDP_FLOW_TIMEOUT
                if flow["protocol"] == 17
                else self.TCP_FLOW_TIMEOUT
            )

            if current_time - flow["last_seen"] >= timeout:
                expired.append(key)

        for key in expired:
            self._complete_flow(key, reason="timeout")

    def expire_idle_flows(self):
        with self.lock:
            self._expire_old_flows(time.time())

    def drain_completed(self):
        with self.lock:
            flows = list(self.completed_flows)
            self.completed_flows.clear()
            return flows

    def get_snapshot(self):
        with self.lock:
            return {
                "active_flows": len(self.active_flows),
                "completed_flows": len(self.completed_flows),
                "total_flows": self.total_flows,
                "completed_flow_count": self.completed_flow_count,

                "total_packets_received": self.total_packets_received,
                "tcp_packets_received": self.tcp_packets_received,
                "udp_packets_received": self.udp_packets_received,
                "unsupported_packets": self.unsupported_packets,

                "timeout_completed_flows": self.timeout_completed_flows,
                "packet_limit_completed_flows": self.packet_limit_completed_flows,
                "tcp_close_completed_flows": self.tcp_close_completed_flows,
                "capacity_completed_flows": self.capacity_completed_flows,
            }
