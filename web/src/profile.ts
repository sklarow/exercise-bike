import { clampAge } from '../../src/hr-zones';

const AGE_KEY = 'yesoul-age';
export const DEFAULT_AGE = 35;

export function loadAge(): number {
  const raw = localStorage.getItem(AGE_KEY);
  if (raw === null) return DEFAULT_AGE;
  return clampAge(Number(raw));
}

export function saveAge(age: number): number {
  const value = clampAge(age);
  localStorage.setItem(AGE_KEY, String(value));
  return value;
}
