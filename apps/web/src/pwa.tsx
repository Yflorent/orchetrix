import { useState, useEffect, useCallback } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function useServiceWorker() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    import("virtual:pwa-register").then(({ registerSW }) => {
      registerSW({
        onRegisteredSW(_url, r) {
          if (r) setRegistration(r);
        },
        onNeedRefresh() {
          setNeedRefresh(true);
        },
      });
    });
  }, []);

  const applyUpdate = useCallback(() => {
    if (registration?.waiting) {
      registration.waiting.postMessage({ type: "SKIP_WAITING" });
      window.location.reload();
    }
  }, [registration]);

  const dismiss = useCallback(() => setNeedRefresh(false), []);

  return { needRefresh, applyUpdate, dismiss };
}

export function useInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    if (window.matchMedia("(display-mode: standalone)").matches) {
      setIsInstalled(true);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") setIsInstalled(true);
    setDeferredPrompt(null);
  }, [deferredPrompt]);

  return { canInstall: !!deferredPrompt && !isInstalled, isInstalled, install };
}

export function UpdatePrompt() {
  const { needRefresh, applyUpdate, dismiss } = useServiceWorker();

  if (!needRefresh) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 shadow-lg max-w-sm">
      <p className="text-sm font-medium text-[var(--color-text-primary)] mb-3">
        Une nouvelle version est disponible.
      </p>
      <div className="flex gap-2 justify-end">
        <button
          onClick={dismiss}
          className="px-3 py-1.5 text-sm rounded-md text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
        >
          Plus tard
        </button>
        <button
          onClick={applyUpdate}
          className="px-3 py-1.5 text-sm rounded-md bg-[#6366f1] text-white hover:bg-[#4f46e5]"
        >
          Mettre à jour
        </button>
      </div>
    </div>
  );
}

export function InstallBanner() {
  const { canInstall, install } = useInstallPrompt();
  const [dismissed, setDismissed] = useState(false);

  if (!canInstall || dismissed) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] p-4 shadow-lg max-w-sm">
      <p className="text-sm font-medium text-[var(--color-text-primary)] mb-1">
        Installer Orchestrix
      </p>
      <p className="text-xs text-[var(--color-text-secondary)] mb-3">
        Accédez rapidement à l'application depuis votre écran d'accueil.
      </p>
      <div className="flex gap-2 justify-end">
        <button
          onClick={() => setDismissed(true)}
          className="px-3 py-1.5 text-sm rounded-md text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
        >
          Non merci
        </button>
        <button
          onClick={install}
          className="px-3 py-1.5 text-sm rounded-md bg-[#6366f1] text-white hover:bg-[#4f46e5]"
        >
          Installer
        </button>
      </div>
    </div>
  );
}
