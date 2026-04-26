import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams, Link } from "react-router";
import { useAuthStore } from "../../lib/auth.js";

interface LoginResponse {
  user: { id: string; email: string; name: string };
  accessToken: string;
  refreshToken: string;
}

export function LoginPage() {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const setAuth = useAuthStore((s) => s.setAuth);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const next = search.get("next") || "/";
  const isDev = import.meta.env.DEV;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message ?? `Erreur ${res.status}`);
      }
      const data = (await res.json()) as LoginResponse;
      setAuth(data.user, {
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      });
      navigate(next, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connexion échouée");
    } finally {
      setLoading(false);
    }
  }

  function continueAsDev() {
    navigate(next, { replace: true });
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--color-bg-secondary)] px-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-[var(--color-border-focus)] flex items-center justify-center text-white font-bold text-xl mb-3">
            O
          </div>
          <h1 className="text-2xl font-semibold text-[var(--color-text-primary)]">
            Orchestrix
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Connectez-vous à votre espace
          </p>
        </div>

        <form
          onSubmit={onSubmit}
          className="bg-[var(--color-bg-primary)] border border-[var(--color-border)] rounded-xl p-6 shadow-sm"
        >
          <div className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-[var(--color-text-primary)] mb-1.5"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vous@exemple.com"
                className="w-full px-3 py-2 text-sm rounded-md border border-[var(--color-border)] bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-border-focus)]"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-[var(--color-text-primary)] mb-1.5"
              >
                Mot de passe
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md border border-[var(--color-border)] bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-border-focus)]"
              />
            </div>

            {error && (
              <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 rounded-md bg-[var(--color-border-focus)] text-white font-medium text-sm hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {loading ? "Connexion…" : "Se connecter"}
            </button>

            <div className="text-center text-sm text-[var(--color-text-secondary)]">
              Pas encore de compte ?{" "}
              <Link
                to="/register"
                className="text-[var(--color-border-focus)] hover:underline font-medium"
              >
                Créer un compte
              </Link>
            </div>
          </div>
        </form>

        {isDev && (
          <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-xl text-sm">
            <div className="font-medium text-amber-900 mb-1">Mode développement</div>
            <p className="text-amber-800 mb-2">
              Un token de développement est actif (<code>X-Dev-Token</code>).
            </p>
            <button
              type="button"
              onClick={continueAsDev}
              className="text-sm font-medium text-amber-900 hover:underline"
            >
              Continuer sans s'authentifier →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
