/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare module "virtual:pwa-register" {
  export interface RegisterSWOptions {
    onRegisteredSW?(swUrl: string, r?: ServiceWorkerRegistration): void;
    onNeedRefresh?(): void;
    onOfflineReady?(): void;
  }
  export function registerSW(
    options?: RegisterSWOptions,
  ): (reloadPage?: boolean) => Promise<void>;
}
