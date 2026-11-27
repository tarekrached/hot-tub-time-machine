import type { AmountEntry } from "shared/chemistry";

export const WIZARD_STORAGE_KEY = "hottub_wizard_state";

// The wizard's in-progress state lives in localStorage so a pending dose survives
// a closed tab or an iOS relaunch. Storage can throw (private mode), so every
// access is guarded.

export function readWizardState(): string | null {
  try {
    const saved = localStorage.getItem(WIZARD_STORAGE_KEY);
    if (saved !== null) return saved;
    // State saved by the sessionStorage version: move it over once.
    const legacy = sessionStorage.getItem(WIZARD_STORAGE_KEY);
    if (legacy === null) return null;
    localStorage.setItem(WIZARD_STORAGE_KEY, legacy);
    sessionStorage.removeItem(WIZARD_STORAGE_KEY);
    return legacy;
  } catch {
    return null;
  }
}

export function writeWizardState(value: string): void {
  try {
    localStorage.setItem(WIZARD_STORAGE_KEY, value);
  } catch {
    // ignore
  }
}

export function clearWizardState(): void {
  try {
    localStorage.removeItem(WIZARD_STORAGE_KEY);
    sessionStorage.removeItem(WIZARD_STORAGE_KEY);
  } catch {
    // ignore
  }
}

// Doses typed in an unfinished test session that haven't been saved yet.
export function readPendingEntries(): AmountEntry[] {
  const saved = readWizardState();
  if (!saved) return [];
  try {
    const totals = (JSON.parse(saved) as { pendingTotals?: Record<string, AmountEntry[]> }).pendingTotals;
    return Object.values(totals ?? {}).flat();
  } catch {
    return [];
  }
}
