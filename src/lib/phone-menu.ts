import { useCallback, useSyncExternalStore } from "react";

/**
 * Places a person can add to the phone menu (ADR-001-42). Home, Assistant and
 * All are always there. The choice stays on the device.
 */
export const PLACES = [
  "items",
  "spaces",
  "declutter",
  "activity",
  "settings",
  "archive",
] as const;
export type Place = (typeof PLACES)[number];

export const MAX_PINS = 2;
const DEFAULT_PINS: Place[] = ["items"];
const STORAGE_KEY = "rapihin.menu";

const isPlace = (value: unknown): value is Place =>
  PLACES.includes(value as Place);

export const parsePins = (stored: string | null): Place[] => {
  try {
    const value: unknown = JSON.parse(stored ?? "null");
    return Array.isArray(value)
      ? [...new Set(value.filter(isPlace))].slice(0, MAX_PINS)
      : DEFAULT_PINS;
  } catch {
    return DEFAULT_PINS;
  }
};

export type PinChange = "added" | "removed" | "full";

export const togglePin = (
  chosen: Place[],
  place: Place
): { change: PinChange; chosen: Place[] } => {
  if (chosen.includes(place)) {
    return {
      change: "removed",
      chosen: chosen.filter((pin) => pin !== place),
    };
  }
  return chosen.length >= MAX_PINS
    ? { change: "full", chosen }
    : { change: "added", chosen: [...chosen, place] };
};

/** The place a path belongs to, for highlighting the menu. */
export const sectionOf = (path: string) => {
  if (path === "/items/archive") {
    return "archive";
  }
  const [, first = ""] = path.split("/");
  return first;
};

const listeners = new Set<() => void>();
let pins: Place[] | null = null;

const read = () => {
  if (!pins) {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      // Storage can be unavailable; the default menu still works.
    }
    pins = parsePins(stored);
  }
  return pins;
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const usePins = () => {
  const current = useSyncExternalStore(subscribe, read, () => DEFAULT_PINS);
  const toggle = useCallback((place: Place): PinChange => {
    const { change, chosen } = togglePin(read(), place);
    pins = chosen;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(chosen));
    } catch {
      // The choice then lasts until the page is closed.
    }
    for (const listener of listeners) {
      listener();
    }
    return change;
  }, []);
  return { pins: current, toggle };
};
