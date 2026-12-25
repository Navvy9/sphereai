import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "react-oidc-context";
import { API_BASE_URL } from "./config";

export default function AuthCallback() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (auth.isLoading) {
      return;
    }

    if (auth.error) {
      return;
    }

    if (!auth.isAuthenticated || !auth.user?.access_token) {
      navigate("/", { replace: true });
      return;
    }

    const checkProfile = async () => {
      try {
        const user = auth.user;
        if (!user?.access_token) {
          throw new Error("No access token available after sign-in");
        }

        const res = await fetch(`${API_BASE_URL}/api/user/profile`, {
          headers: {
            Authorization: `Bearer ${user.access_token}`,
            "x-id-token": user?.id_token || "",
          },
        });

        if (!res.ok) {
          throw new Error(`Profile check failed: ${res.status}`);
        }

        const data = await res.json();
        navigate(data.name ? "/dashboard" : "/complete-profile", { replace: true });
      } catch (err: unknown) {
        console.error(err);
        setError(err instanceof Error ? err.message : "Unable to verify profile");
      }
    };

    checkProfile();
  }, [auth.error, auth.isAuthenticated, auth.isLoading, auth.user, navigate]);

  if (auth.error) {
    return (
      <div className="dashboard-error">
        <p>{auth.error.message || "Unable to complete sign-in"}</p>
        <button
          className="btn"
          onClick={async () => {
            await auth.removeUser();
            for (let index = localStorage.length - 1; index >= 0; index--) {
              const key = localStorage.key(index);
              if (key?.startsWith("oidc.")) localStorage.removeItem(key);
            }
            for (let index = sessionStorage.length - 1; index >= 0; index--) {
              const key = sessionStorage.key(index);
              if (key?.startsWith("oidc.")) sessionStorage.removeItem(key);
            }
            window.location.replace(import.meta.env.VITE_COGNITO_POST_LOGOUT_REDIRECT_URI || "/");
          }}
        >
          Clear sign-in state
        </button>
      </div>
    );
  }

  if (error) {
    return (
      <div className="dashboard-error">
        <p>{error}</p>
        <button
          className="btn"
          onClick={async () => {
            await auth.removeUser();
            ["oidc."].forEach((prefix) => {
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
          }}
        >
          Clear sign-in state
        </button>
      </div>
    );
  }
  return <h2>Signing you in...</h2>;
}
