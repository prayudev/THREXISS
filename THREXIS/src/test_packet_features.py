
import numpy as np
from scapy.all import IP, TCP

from src.packet_monitor import PacketMonitor


monitor = PacketMonitor()

client = "192.168.1.10"
server = "192.168.1.20"

def send_packet(src, dst, sport, dport, flags, timestamp):
    packet = (
        IP(src=src, dst=dst)
        / TCP(sport=sport, dport=dport, flags=flags)
    )

    packet.time = timestamp
    monitor.process_packet(packet)


# Simulate TCP connection
send_packet(client, server, 50000, 443, "S", 1000.0)
send_packet(server, client, 443, 50000, "SA", 1000.1)
send_packet(client, server, 50000, 443, "A", 1000.2)

# Close TCP connection
send_packet(client, server, 50000, 443, "FA", 1000.3)
send_packet(server, client, 443, 50000, "FA", 1000.4)

# Extract completed flow features
results = monitor.get_completed_flow_features()

print("Completed flows extracted:", len(results))

assert len(results) == 1, "Expected one completed flow"

features = results[0]["features"]

print("Extracted features:", len(features))
print("Source:", results[0]["source"])
print("Destination:", results[0]["destination"])
print("Protocol:", results[0]["protocol"])

values = np.array(list(features.values()), dtype=np.float64)

assert len(features) == 69, "Expected exactly 69 features"
assert np.isfinite(values).all(), "NaN or Infinity found"

print("\nFeature count validation PASSED")
print("NaN/Infinity validation PASSED")
print("PACKET TO FEATURE EXTRACTION TEST PASSED")
