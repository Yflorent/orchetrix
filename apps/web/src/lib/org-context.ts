import { create } from "zustand";
import { persist } from "zustand/middleware";

interface OrgState {
  currentOrgId: string | null;
  setCurrentOrgId: (id: string | null) => void;
}

export const useOrgStore = create<OrgState>()(
  persist(
    (set) => ({
      currentOrgId: null,
      setCurrentOrgId: (id: string | null) => set({ currentOrgId: id }),
    }),
    {
      name: "orgId",
      partialize: (state) => ({ currentOrgId: state.currentOrgId }),
      storage: {
        getItem: (name) => {
          const raw = localStorage.getItem(name);
          if (!raw) return null;
          try {
            return JSON.parse(raw);
          } catch {
            const legacy = raw;
            return { state: { currentOrgId: legacy }, version: 0 };
          }
        },
        setItem: (name, value) =>
          localStorage.setItem(name, JSON.stringify(value)),
        removeItem: (name) => localStorage.removeItem(name),
      },
    },
  ),
);

export function useCurrentOrgId(): string {
  return useOrgStore((s) => s.currentOrgId) ?? "default";
}

export function useCurrentOrgIdOrNull(): string | null {
  return useOrgStore((s) => s.currentOrgId);
}
