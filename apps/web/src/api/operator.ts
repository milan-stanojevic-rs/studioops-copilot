import { useSyncExternalStore } from 'react';

export const OPERATORS = [
  { id: 'marta.nowak', name: 'Marta Nowak', role: 'Release manager' },
  { id: 'lena.hartmann', name: 'Lena Hartmann', role: 'Localization' },
  { id: 'james.okafor', name: 'James Okafor', role: 'Legal' },
  { id: 'priya.raman', name: 'Priya Raman', role: 'Launch operations' },
  { id: 'sofia.mendes', name: 'Sofia Mendes', role: 'Regional lead' },
] as const;

const KEY = 'studioops.operator';
const listeners = new Set<() => void>();
const isKnown = (id: string | null) => OPERATORS.some((o) => o.id === id);

function readStored() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

const stored = readStored();
let current: string = isKnown(stored) ? stored! : OPERATORS[0].id;

export const getOperator = () => current;

export function setOperator(id: string) {
  current = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // The choice still applies until the page is reloaded.
  }
  for (const notify of listeners) notify();
}

export const useOperator = () =>
  useSyncExternalStore((notify) => {
    listeners.add(notify);
    return () => listeners.delete(notify);
  }, getOperator);

export const operatorName = (id: string) =>
  id === 'ai.intake' ? 'AI intake' : (OPERATORS.find((o) => o.id === id)?.name ?? id);
