
from scapy.all import IP, TCP, UDP
from src.flow_engine import FlowEngine


engine = FlowEngine()

client = "192.168.1.10"
server = "192.168.1.20"

def send_packet(src, dst, sport, dport, flags, timestamp):
    packet = (
        IP(src=src, dst=dst)
        / TCP(sport=sport, dport=dport, flags=flags)
    )
    packet.time = timestamp
    engine.process_packet(packet)

# TCP handshake
send_packet(client, server, 50000, 443, "S", 1000.0)
send_packet(server, client, 443, 50000, "SA", 1000.1)

# First direction FIN
send_packet(client, server, 50000, 443, "FA", 1000.2)

print("After first FIN:", engine.get_snapshot())

# Reverse direction FIN
send_packet(server, client, 443, 50000, "FA", 1000.3)

print("After second FIN:", engine.get_snapshot())

completed = engine.drain_completed()

assert len(completed) == 1, "TCP flow was not completed!"
assert len(completed[0]["forward"]) == 2
assert len(completed[0]["backward"]) == 2

print("\nTCP FLOW TEST PASSED")
print("Forward packets:", len(completed[0]["forward"]))
print("Backward packets:", len(completed[0]["backward"]))

# Test RST termination
rst_engine = FlowEngine()

rst_packet = (
    IP(src="192.168.1.10", dst="192.168.1.20")
    / TCP(sport=50001, dport=443, flags="R")
)

rst_packet.time = 2000.0
rst_engine.process_packet(rst_packet)

rst_stats = rst_engine.get_snapshot()

print("\nRST Test:", rst_stats)

assert rst_stats["active_flows"] == 0
assert rst_stats["completed_flows"] == 1

print("TCP RST TEST PASSED")


# Test flow timeout
timeout_engine = FlowEngine()

udp_packet = (
    IP(src="192.168.1.10", dst="192.168.1.20")
    / UDP(sport=53000, dport=53)
)

udp_packet.time = 3000.0
timeout_engine.process_packet(udp_packet)

# Send another packet after FLOW_TIMEOUT
next_packet = (
    IP(src="192.168.1.30", dst="192.168.1.40")
    / UDP(sport=53001, dport=53)
)

next_packet.time = 3121.0
timeout_engine.process_packet(next_packet)

print("\nTimeout Test:", timeout_engine.get_snapshot())

assert timeout_engine.get_snapshot()["completed_flows"] == 1

print("FLOW TIMEOUT TEST PASSED")
