import { useEffect, useMemo, useState } from "react";
import { useAuth } from "react-oidc-context";
import { useNavigate } from "react-router-dom";
import UploadForm from "./components/UploadForm";
import DocumentList from "./components/DocumentList";
import ChatPanel from "./components/ChatPanel";
import ThreeScene from "./ThreeScene";

export default function Dashboard() {
  const auth = useAuth();
  const navigate = useNavigate();
  // Dev-only: log auth state to help diagnose 401 profile errors
  // Remove this in production
  // eslint-disable-next-line no-console
  console.log("Auth state:", { isLoading: auth.isLoading, isAuthenticated: auth.isAuthenticated, user: auth.user });
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [docsCount, setDocsCount] = useState<number | null>(null);
  const [storageMb, setStorageMb] = useState<number | null>(null);

  useEffect(() => {
    const loadProfile = async () => {
      if (!auth.user?.access_token) {
        return;
      }

      try {
        const res = await fetch("http://localhost:5001/api/user/profile", {
          headers: {
            Authorization: `Bearer ${auth.user.access_token}`,
            "x-id-token": auth.user?.id_token || "",
          },
        });

        if (!res.ok) {
          throw new Error(`Failed to load profile: ${res.status}`);
        }

        const data = await res.json();
        setName(data.name || null);
        if (!data.name) {
          navigate("/complete-profile");
        }
      } catch (err: any) {
        setError(err?.message || "Unable to load profile");
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, [auth.user, auth.isLoading, navigate]);

  useEffect(() => {
    const loadStats = async () => {
      if (!auth.user?.access_token) return;
      try {
        const res = await fetch("http://localhost:5001/api/documents?page=1&limit=1000", {
          headers: {
            Authorization: `Bearer ${auth.user.access_token}`,
            "x-id-token": auth.user?.id_token || "",
          },
        });
        if (!res.ok) return;
        const data = await res.json();
        const docs = Array.isArray(data) ? data : data.docs || [];
        setDocsCount(docs.length);
        const totalBytes = docs.reduce((s: number, d: any) => s + (d.fileSize || 0), 0);
        setStorageMb(Math.round((totalBytes / 1024 / 1024) * 100) / 100);
      } catch (e) {
        // ignore
      }
    };

    loadStats();
  }, [auth.user, refreshKey]);

  const userBadge = useMemo(() => {
    if (!name) return "Vault Manager";
    return name.split(" ")[0];
  }, [name]);

  if (auth.isLoading || loading) return <div className="dashboard-loading">Loading dashboard...</div>;
  if (error) return <div className="dashboard-error">{error}</div>;

  const handleLogout = async () => {
    await auth.removeUser?.();

    const authority = import.meta.env.VITE_COGNITO_AUTHORITY;
    const clientId = import.meta.env.VITE_COGNITO_CLIENT_ID;
    const logoutUri = import.meta.env.VITE_COGNITO_POST_LOGOUT_REDIRECT_URI;

    try {
      const configRes = await fetch(`${authority}/.well-known/openid-configuration`);
      if (!configRes.ok) {
        throw new Error(`Unable to load OIDC config: ${configRes.status}`);
      }
      const config = await configRes.json();
      const logoutUrl = new URL(config.end_session_endpoint);
      logoutUrl.searchParams.set("client_id", clientId);
      logoutUrl.searchParams.set("logout_uri", logoutUri);
      window.location.assign(logoutUrl.toString());
    } catch (err) {
      console.warn("Logout redirect failed, clearing local session", err);
      navigate("/");
    }
  };

  return (
    <div className="workspace-dashboard">
      <header className="workspace-topbar">
        <a className="workspace-brand" href="/dashboard" aria-label="SphereAI home">
          <span className="workspace-brand-mark">S</span>
          <span>SphereAI</span>
        </a>
        <div className="workspace-account">
          <span className="workspace-user">{userBadge}</span>
          <button className="workspace-logout" onClick={handleLogout}>Sign out</button>
        </div>
      </header>

      <main className="workspace-content">
        <section className="workspace-intro">
          <div className="workspace-intro-copy">
            <span className="workspace-eyebrow">YOUR PRIVATE KNOWLEDGE SPACE</span>
            <h1>Find answers in your documents.</h1>
            <p>Ask a question in plain language. SphereAI searches your uploaded files and shows where each answer came from.</p>
            <button
              className="workspace-primary-button"
              onClick={() =>
                document.getElementById("upload-section")?.scrollIntoView({
                  behavior: "smooth",
                  block: "center",
                })
              }
            >
              Add a document <span aria-hidden="true">+</span>
            </button>
          </div>
          <div className="workspace-art" aria-hidden="true">
            <span className="workspace-art-glow" />
            <ThreeScene className="workspace-orb" />
          </div>
        </section>

        <section className="workspace-stats" aria-label="Library summary">
          <div className="workspace-stat">
            <span className="workspace-stat-label">Documents</span>
            <strong>{docsCount ?? 0}</strong>
          </div>
          <span className="workspace-stat-divider" />
          <div className="workspace-stat">
            <span className="workspace-stat-label">Storage used</span>
            <strong>{storageMb ?? 0} <small>MB</small></strong>
          </div>
          <span className="workspace-stat-note">
            <span className="workspace-status-dot" /> Private to you
          </span>
          <button className="workspace-refresh" onClick={() => setRefreshKey((key) => key + 1)}>
            Refresh library
          </button>
        </section>

        <section className="workspace-grid">
          <div className="workspace-chat-area">
            <ChatPanel />
          </div>
          <aside className="workspace-upload card" id="upload-section">
            <span className="workspace-section-kicker">GROW YOUR LIBRARY</span>
            <h2>Add a document</h2>
            <p>Upload PDFs, images, and text files to make them searchable in chat.</p>
            <UploadForm onUploaded={() => setRefreshKey((key) => key + 1)} />
          </aside>
        </section>

        <section className="workspace-library">
          <div className="workspace-library-heading">
            <div>
              <span className="workspace-section-kicker">YOUR FILES</span>
              <h2>Document library</h2>
            </div>
            <span className="workspace-library-count">{docsCount ?? 0} files</span>
          </div>
          <DocumentList refreshKey={refreshKey} />
        </section>
      </main>
    </div>
  );
}
