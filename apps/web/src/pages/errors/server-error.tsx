import { useNavigate } from "react-router";

export function ServerErrorPage() {
  const navigate = useNavigate();

  return (
    <div className="flex items-center justify-center min-h-[60vh] p-6">
      <div className="text-center max-w-md">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-red-100 dark:bg-red-950 flex items-center justify-center">
          <svg className="w-8 h-8 text-red-600 dark:text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
          </svg>
        </div>
        <div className="text-4xl font-bold text-[var(--color-text-tertiary)] mb-2">500</div>
        <h1 className="text-xl font-semibold text-[var(--color-text-primary)] mb-2">
          Erreur serveur
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)] mb-6">
          Le serveur a rencontré une erreur inattendue. Veuillez réessayer dans quelques instants.
        </p>
        <div className="flex gap-3 justify-center">
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--color-border-focus)] text-white hover:opacity-90 transition-opacity"
          >
            Recharger la page
          </button>
          <button
            onClick={() => navigate("/")}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition-colors"
          >
            Accueil
          </button>
        </div>
      </div>
    </div>
  );
}
