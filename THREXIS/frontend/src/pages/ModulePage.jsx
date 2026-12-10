
import { Shield, Clock } from "lucide-react";

function ModulePage({ title, description }) {
  return (
    <section className="panel" style={{ marginTop: "28px", minHeight: "300px" }}>
      <div className="panel-header">
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
        <Shield size={24} color="#39b8ff" />
      </div>

      <div
        style={{
          minHeight: "220px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          gap: "12px",
        }}
      >
        <Clock size={32} color="#8490a5" />

        <h3 style={{ margin: 0 }}>Module Under Development</h3>

        <p style={{ color: "#8490a5", fontSize: "12px", maxWidth: "400px" }}>
          This module will display verified information collected by the
          THREXIS monitoring engine. No simulated security events are shown.
        </p>
      </div>
    </section>
  );
}

export default ModulePage;
