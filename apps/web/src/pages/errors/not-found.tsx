import { useNavigate } from "react-router";

export function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <div className="flex items-center justify-center min-h-[60vh] p-6">
      <div className="text-center max-w-md">
        <div className="text-6xl font-bold text-[var(--color-text-tertiary)] mb-2">404</div>
        <h1 className="text-xl font-semibold text-[var(--color-text-primary)] mb-2">
          Page non trouvée
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)] mb-6">
          La page que vous recherchez n'existe pas ou a été déplacée.
        </p>
        <div className="flex gap-3 justify-center">
          <button
            onClick={() => navigate(-1)}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition-colors"
          >
            Retour
          </button>
          <button
            onClick={() => navigate("/")}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--color-border-focus)] text-white hover:opacity-90 transition-opacity"
          >
            Accueil
          </button>
        </div>
      </div>
    </div>
  );
}
