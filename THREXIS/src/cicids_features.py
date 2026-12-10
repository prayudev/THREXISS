
import numpy as np


def safe_stats(values):
    """Return min, max, mean and population standard deviation."""
    if not values:
        return 0.0, 0.0, 0.0, 0.0

    values = np.asarray(values, dtype=np.float64)

    return (
        float(np.min(values)),
        float(np.max(values)),
        float(np.mean(values)),
        float(np.std(values))
    )


def iat_stats(packets):
    """Inter-arrival statistics in microseconds."""
    times = sorted(p["timestamp"] for p in packets)

    intervals = [
        (times[i] - times[i - 1]) * 1_000_000
        for i in range(1, len(times))
    ]

    if not intervals:
        return 0.0, 0.0, 0.0, 0.0, 0.0

    minimum, maximum, mean, std = safe_stats(intervals)

    return sum(intervals), mean, std, maximum, minimum


def active_idle_stats(packets):
    """Estimate active and idle periods using a 1-second threshold."""
    times = sorted(p["timestamp"] for p in packets)

    if len(times) < 2:
        return (0.0,) * 8

    active_periods = []
    idle_periods = []

    burst_start = times[0]
    previous = times[0]

    for current in times[1:]:
        gap = (current - previous) * 1_000_000

        if gap > 1_000_000:
            active_periods.append(
                (previous - burst_start) * 1_000_000
            )
            idle_periods.append(gap)
            burst_start = current

        previous = current

    active_periods.append(
        (previous - burst_start) * 1_000_000
    )

    active = safe_stats(active_periods)
    idle = safe_stats(idle_periods)

    # Mean, Std, Max, Min
    return (
        active[2], active[3], active[1], active[0],
        idle[2], idle[3], idle[1], idle[0]
    )


def extract_features(flow):
    """Build a 69-column CICIDS-compatible feature dictionary."""

    fwd = flow["forward"]
    bwd = flow["backward"]

    all_packets = sorted(
        fwd + bwd,
        key=lambda p: p["timestamp"]
    )

    if not all_packets:
        raise ValueError("Cannot extract features from an empty flow")

    fwd_lengths = [p["length"] for p in fwd]
    bwd_lengths = [p["length"] for p in bwd]
    all_lengths = [p["length"] for p in all_packets]

    fwd_payload = [p["payload_length"] for p in fwd]
    bwd_payload = [p["payload_length"] for p in bwd]

    fwd_min, fwd_max, fwd_mean, fwd_std = safe_stats(fwd_lengths)
    bwd_min, bwd_max, bwd_mean, bwd_std = safe_stats(bwd_lengths)

    packet_min, packet_max, packet_mean, packet_std = safe_stats(
        all_lengths
    )

    flow_start = min(p["timestamp"] for p in all_packets)
    flow_end = max(p["timestamp"] for p in all_packets)

    duration = (flow_end - flow_start) * 1_000_000
    total_packets = len(all_packets)
    total_bytes = sum(all_lengths)

    fwd_count = len(fwd)
    bwd_count = len(bwd)

    fwd_iat = iat_stats(fwd)
    bwd_iat = iat_stats(bwd)

    flow_iat = iat_stats(all_packets)

    flags = [p["tcp_flags"] for p in all_packets]

    fwd_flags = [p["tcp_flags"] for p in fwd]

    active_idle = active_idle_stats(all_packets)

    fwd_header = sum(p["header_length"] for p in fwd)
    bwd_header = sum(p["header_length"] for p in bwd)

    features = {
        "Destination Port": flow["destination"][1],
        "Flow Duration": duration,

        "Total Fwd Packets": fwd_count,
        "Total Backward Packets": bwd_count,

        "Total Length of Fwd Packets": sum(fwd_lengths),
        "Total Length of Bwd Packets": sum(bwd_lengths),

        "Fwd Packet Length Max": fwd_max,
        "Fwd Packet Length Min": fwd_min,
        "Fwd Packet Length Mean": fwd_mean,
        "Fwd Packet Length Std": fwd_std,

        "Bwd Packet Length Max": bwd_max,
        "Bwd Packet Length Min": bwd_min,
        "Bwd Packet Length Mean": bwd_mean,
        "Bwd Packet Length Std": bwd_std,

        "Flow Bytes/s": (
            total_bytes * 1_000_000 / duration
            if duration > 0 else 0
        ),

        "Flow Packets/s": (
            total_packets * 1_000_000 / duration
            if duration > 0 else 0
        ),

        "Flow IAT Mean": flow_iat[1],
        "Flow IAT Std": flow_iat[2],
        "Flow IAT Max": flow_iat[3],
        "Flow IAT Min": flow_iat[4],

        "Fwd IAT Total": fwd_iat[0],
        "Fwd IAT Mean": fwd_iat[1],
        "Fwd IAT Std": fwd_iat[2],
        "Fwd IAT Max": fwd_iat[3],
        "Fwd IAT Min": fwd_iat[4],

        "Bwd IAT Total": bwd_iat[0],
        "Bwd IAT Mean": bwd_iat[1],
        "Bwd IAT Std": bwd_iat[2],
        "Bwd IAT Max": bwd_iat[3],
        "Bwd IAT Min": bwd_iat[4],

        "Fwd PSH Flags": sum(bool(x & 0x08) for x in fwd_flags),
        "Fwd URG Flags": sum(bool(x & 0x20) for x in fwd_flags),

        "Fwd Header Length": fwd_header,
        "Bwd Header Length": bwd_header,

        "Fwd Packets/s": (
            fwd_count * 1_000_000 / duration
            if duration > 0 else 0
        ),

        "Bwd Packets/s": (
            bwd_count * 1_000_000 / duration
            if duration > 0 else 0
        ),

        "Min Packet Length": packet_min,
        "Max Packet Length": packet_max,
        "Packet Length Mean": packet_mean,
        "Packet Length Std": packet_std,
        "Packet Length Variance": packet_std ** 2,

        "FIN Flag Count": sum(bool(x & 0x01) for x in flags),
        "SYN Flag Count": sum(bool(x & 0x02) for x in flags),
        "RST Flag Count": sum(bool(x & 0x04) for x in flags),
        "PSH Flag Count": sum(bool(x & 0x08) for x in flags),
        "ACK Flag Count": sum(bool(x & 0x10) for x in flags),
        "URG Flag Count": sum(bool(x & 0x20) for x in flags),
        "CWE Flag Count": sum(bool(x & 0x80) for x in flags),
        "ECE Flag Count": sum(bool(x & 0x40) for x in flags),

        "Down/Up Ratio": (
            bwd_count / fwd_count if fwd_count else 0
        ),

        "Average Packet Size": packet_mean,
        "Avg Fwd Segment Size": fwd_mean,
        "Avg Bwd Segment Size": bwd_mean,

        "Subflow Fwd Packets": fwd_count,
        "Subflow Fwd Bytes": sum(fwd_lengths),
        "Subflow Bwd Packets": bwd_count,
        "Subflow Bwd Bytes": sum(bwd_lengths),

        "Init_Win_bytes_forward": (
            fwd[0]["window"] if fwd else 0
        ),
        "Init_Win_bytes_backward": (
            bwd[0]["window"] if bwd else 0
        ),

        "act_data_pkt_fwd": sum(
            p["payload_length"] > 0 for p in fwd
        ),

        "min_seg_size_forward": (
            min(p["header_length"] for p in fwd)
            if fwd else 0
        ),

        "Active Mean": active_idle[0],
        "Active Std": active_idle[1],
        "Active Max": active_idle[2],
        "Active Min": active_idle[3],

        "Idle Mean": active_idle[4],
        "Idle Std": active_idle[5],
        "Idle Max": active_idle[6],
        "Idle Min": active_idle[7],
    }

    return features
