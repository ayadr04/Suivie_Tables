import { useSyncExternalStore } from "react";
import { demoCorrections } from "./demo-data";
import type { Correction, TableState } from "./types";

const IS_DEMO = !import.meta.env["VITE_RESTAUAI_API_URL"];

/** Corrections locales (Human-in-the-Loop). Avec le backend connecté, la liste fait foi côté
 * serveur (analysis.db) : ce store ne garde que l'affichage immédiat en attendant le rechargement. */
let corrections: Correction[] = IS_DEMO ? [...demoCorrections] : [];
let overrides: Record<string, TableState> = {};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let snap = { corrections, overrides };

export function addCorrection(c: Omit<Correction, "id" | "at">) {
  if (IS_DEMO) corrections = [{ ...c, id: `c${Date.now()}`, at: new Date().toISOString() }, ...corrections];
  overrides = { ...overrides, [c.tableId]: c.corrected };
  snap = { corrections, overrides };
  emit();
}

/** Appelé quand une autre analyse devient active : les corrections locales ne s'appliquent plus. */
export function resetLocalCorrections() {
  overrides = {};
  snap = { corrections, overrides };
  emit();
}

export function useCorrections() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => snap,
    () => snap,
  );
}
