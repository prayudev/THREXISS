
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

import {
  Activity,
  Shield,
  LayoutDashboard,
  Monitor,
  ShieldAlert,
  Bell,
  Map,
  BrainCircuit,
  FileText,
  Settings,
  ChevronRight,
  Menu,
  PanelLeftClose,
  X,
} from "lucide-react";

import "../App.css";

const navigation = [
  { name: "Overview", path: "/", icon: LayoutDashboard },
  { name: "Live Network", path: "/live-network", icon: Activity },
  { name: "Devices", path: "/devices", icon: Monitor },
  { name: "Threat Detection", path: "/threat-detection", icon: ShieldAlert },
  { name: "Security Alerts", path: "/security-alerts", icon: Bell },
  { name: "Attack Origin Map", path: "/attack-map", icon: Map },
  { name: "AI Analysis", path: "/ai-analysis", icon: BrainCircuit },
  { name: "Reports", path: "/reports", icon: FileText },
];

function SidebarLayout() {
  const location = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(
    () => window.innerWidth > 768
  );

  const isMobile = () => window.innerWidth <= 768;

  // Automatically adjust sidebar on screen resize
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth <= 768) {
        setSidebarOpen(false);
      } else {
        setSidebarOpen(true);
      }
    };

    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Close sidebar after navigation on mobile
  useEffect(() => {
    if (isMobile()) {
      setSidebarOpen(false);
    }
  }, [location.pathname]);

  const currentPage =
    navigation.find((item) => item.path === location.pathname)?.name ||
    "Settings";

  const toggleSidebar = () => {
    setSidebarOpen((previous) => !previous);
  };

  const closeMobileSidebar = () => {
    if (isMobile()) {
      setSidebarOpen(false);
    }
  };

  return (
    <div
      className={`app-shell ${
        sidebarOpen ? "sidebar-open" : "sidebar-hidden"
      }`}
    >
      {/* Mobile Overlay */}
      <div
        className={`sidebar-overlay ${
          sidebarOpen && isMobile() ? "visible" : ""
        }`}
        onClick={closeMobileSidebar}
      />

      {/* Sidebar Toggle Button */}
      <button
        type="button"
        className={`sidebar-toggle ${
          sidebarOpen ? "is-open" : "is-closed"
        }`}
        onClick={toggleSidebar}
        aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
        aria-expanded={sidebarOpen}
        title={sidebarOpen ? "Close sidebar" : "Open sidebar"}
      >
        {sidebarOpen ? (
          isMobile() ? <X size={21} /> : <PanelLeftClose size={20} />
        ) : (
          <Menu size={21} />
        )}
      </button>

      {/* Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Shield size={25} />
          </div>

          <div>
            <h2>THREXIS</h2>
            <span>NETWORK SECURITY</span>
          </div>
        </div>

        <div className="nav-label">MAIN MENU</div>

        <nav className="sidebar-nav">
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/"}
                onClick={closeMobileSidebar}
                className={({ isActive }) =>
                  `nav-item ${isActive ? "active" : ""}`
                }
              >
                <Icon size={19} />
                <span>{item.name}</span>
                <ChevronRight className="nav-chevron" size={15} />
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <NavLink
            to="/settings"
            onClick={closeMobileSidebar}
            className={({ isActive }) =>
              `nav-item ${isActive ? "active" : ""}`
            }
          >
            <Settings size={19} />
            <span>Settings</span>
            <ChevronRight className="nav-chevron" size={15} />
          </NavLink>

          <div className="system-card">
            <span className="system-dot"></span>

            <div>
              <strong>THREXIS Engine</strong>
              <small>Network Security Platform</small>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Dashboard */}
      <main className="main-content">
        <header className="topbar">
          <div className="header-horizontal">
            <div className="header-breadcrumb">
              THREXIS <ChevronRight size={13} /> {currentPage}
            </div>

            <div className="header-divider"></div>

            <h1 className="header-page-title">{currentPage}</h1>

            <p className="header-description">
              Network monitoring and threat intelligence platform
            </p>

            <div className="header-platform">
              <span className="platform-indicator"></span>
              SECURITY PLATFORM
            </div>
          </div>
        </header>

        <div className="page-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

export default SidebarLayout;
