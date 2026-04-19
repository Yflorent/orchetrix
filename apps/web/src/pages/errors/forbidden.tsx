import { useNavigate } from "react-router";

export function ForbiddenPage() {
  const navigate = useNavigate();

  return (
    <div className="flex items-center justify-center min-h-[60vh] p-6">
      <div className="text-center max-w-md">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-amber-100 dark:bg-amber-950 flex items-center justify-center">
          <svg className="w-8 h-8 text-amber-600 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
          </svg>
        </div>
        <div className="text-4xl font-bold text-[var(--color-text-tertiary)] mb-2">403</div>
        <h1 className="text-xl font-semibold text-[var(--color-text-primary)] mb-2">
          Accès refusé
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)] mb-6">
          Vous n'avez pas les permissions nécessaires pour accéder à cette ressource.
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
