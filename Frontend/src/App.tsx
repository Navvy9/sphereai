import { useAuth } from "react-oidc-context";
import { Navigate } from "react-router-dom";
import ThreeScene from "./ThreeScene";

function App() {
  const auth = useAuth();

  if (auth.isLoading) return <div>Loading...</div>;

  if (auth.error) {
    const restartSignIn = async () => {
      await auth.removeUser();
      ["oidc.", "oidc.user"].forEach((prefix) => {
        for (let index = localStorage.length - 1; index >= 0; index--) {
          const key = localStorage.key(index);
          if (key?.startsWith(prefix)) localStorage.removeItem(key);
        }
        for (let index = sessionStorage.length - 1; index >= 0; index--) {
          const key = sessionStorage.key(index);
          if (key?.startsWith(prefix)) sessionStorage.removeItem(key);
        }
      });
      window.location.replace(import.meta.env.VITE_COGNITO_POST_LOGOUT_REDIRECT_URI || "/");
    };

    return (
      <div className="auth-hero">
        <div className="auth-hero-card">
          <div className="auth-hero-content">
            <span className="hero-badge">SphereAI</span>
            <h1>Sign-in could not be completed.</h1>
            <p className="hero-copy">
              {auth.error.message}
            </p>
            <p className="auth-subtext">
              Use http://localhost:5173 consistently. A stale callback state may remain after switching browser addresses or restarting sign-in.
            </p>
            <button className="btn animated-btn" onClick={restartSignIn}>
              Clear sign-in state
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (auth.isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="auth-hero">
      <div className="auth-hero-card">
        <div className="auth-hero-content">
          <span className="hero-badge">SphereAI</span>
          <h1>Your secure AI document vault.</h1>
          <p className="hero-copy">
            Keep personal records, receipts, and trusted documents protected with secure Cognito login, encrypted storage, and fast metadata search.
          </p>
          <div className="hero-features auth-features">
            <span>Secure login</span>
            <span>Encrypted storage</span>
            <span>Smart search</span>
          </div>
          <button className="btn animated-btn" onClick={() => auth.signinRedirect()}>Get Started With SphereAI</button>
          <p className="auth-subtext">Powered by AWS Cognito for a safe, trusted sign-in experience.</p>
        </div>
        <div className="auth-hero-visual">
          <ThreeScene />
          <p className="hero-visual-copy">A live SphereAI lens for secure documents and instant retrieval.</p>
        </div>
      </div>
    </div>
  );
}

export default App;
