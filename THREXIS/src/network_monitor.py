
import psutil
import time
import socket
from datetime import datetime


def format_speed(speed_kbps):

    if speed_kbps >= 1024 * 1024:
        return f"{speed_kbps / (1024 * 1024):.2f} GB/s"

    elif speed_kbps >= 1024:
        return f"{speed_kbps / 1024:.2f} MB/s"

    else:
        return f"{speed_kbps:.2f} KB/s"


class NetworkMonitor:

    def __init__(self):
        self.previous_stats = psutil.net_io_counters()
        self.previous_time = time.time()

    # -----------------------------------
    # LIVE NETWORK SPEED
    # -----------------------------------

    def get_stats(self):

        current_stats = psutil.net_io_counters()
        current_time = time.time()

        elapsed = max(current_time - self.previous_time, 0.001)

        upload_kbps = (
            current_stats.bytes_sent - self.previous_stats.bytes_sent
        ) / elapsed / 1024

        download_kbps = (
            current_stats.bytes_recv - self.previous_stats.bytes_recv
        ) / elapsed / 1024

        self.previous_stats = current_stats
        self.previous_time = current_time

        return {
            "timestamp": datetime.now().strftime("%H:%M:%S"),

            "upload_speed": format_speed(upload_kbps),
            "download_speed": format_speed(download_kbps),

            "upload_kbps": round(upload_kbps, 2),
            "download_kbps": round(download_kbps, 2),

            "total_uploaded_mb": round(
                current_stats.bytes_sent / (1024 ** 2), 2
            ),

            "total_downloaded_mb": round(
                current_stats.bytes_recv / (1024 ** 2), 2
            )
        }

    # -----------------------------------
    # ACTIVE NETWORK CONNECTIONS
    # -----------------------------------

    def get_connections(self):

        connections = []

        try:
            active_connections = psutil.net_connections(kind="inet")

            for conn in active_connections:

                if not conn.laddr:
                    continue

                local_ip = conn.laddr.ip
                local_port = conn.laddr.port

                remote_ip = conn.raddr.ip if conn.raddr else None
                remote_port = conn.raddr.port if conn.raddr else None

                protocol = (
                    "TCP" if conn.type == socket.SOCK_STREAM
                    else "UDP"
                )

                process_name = "Unknown"

                if conn.pid:
                    try:
                        process_name = psutil.Process(conn.pid).name()
                    except (psutil.NoSuchProcess, psutil.AccessDenied):
                        pass

                connections.append({
                    "protocol": protocol,
                    "local_ip": local_ip,
                    "local_port": local_port,
                    "remote_ip": remote_ip,
                    "remote_port": remote_port,
                    "status": conn.status,
                    "pid": conn.pid,
                    "process": process_name
                })

        except psutil.AccessDenied:
            return {
                "error": "Access denied. Run backend as Administrator."
            }

        return connections


# -----------------------------------
# STANDALONE TEST
# -----------------------------------

if __name__ == "__main__":

    monitor = NetworkMonitor()

    print("THREXIS LIVE NETWORK MONITOR STARTED")
    print("------------------------------------")

    try:
        while True:

            stats = monitor.get_stats()

            print(
                f"[{stats['timestamp']}] "
                f"Upload: {stats['upload_speed']} | "
                f"Download: {stats['download_speed']}"
            )

            time.sleep(1)

    except KeyboardInterrupt:
        print("\nTHREXIS monitoring stopped.")
