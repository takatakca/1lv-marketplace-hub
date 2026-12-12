const preferences = {
  history: "1lvca:allow-history:v1",
  invitation: "1lvca:signup-invitation:v1",
};
const histories = {
  searches: { key: "1lvca:recent-searches:v1", max: 8 },
  products: { key: "1lvca:recent:v1", max: 12 },
};
type Preference = keyof typeof preferences;
type HistoryKind = keyof typeof histories;
const change = "1lvca:privacy-change";
const blocked = new Set<Preference>();

export function preferenceEnabled(name: Preference) {
  if (typeof window === "undefined" || blocked.has(name)) return false;
  try {
    const value = window.localStorage.getItem(preferences[name]);
    // The guest invitation needs no browsing data. History always requires an explicit opt-in.
    return value === "yes" || (value === null && name === "invitation");
  } catch {
    return false;
  }
}

export function subscribePrivacy(sync: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || Object.values(preferences).includes(event.key)) sync();
  };
  window.addEventListener(change, sync);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(change, sync);
    window.removeEventListener("storage", onStorage);
  };
}

export function clearHistory(kind: HistoryKind) {
  try {
    window.localStorage.removeItem(histories[kind].key);
    return true;
  } catch {
    return false;
  }
}

export function setPreference(name: Preference, enabled: boolean) {
  if (typeof window === "undefined") return false;
  let saved = true;
  try {
    window.localStorage.setItem(preferences[name], enabled ? "yes" : "no");
    blocked.delete(name);
  } catch {
    // Fail closed for this tab even if a previous "yes" can still be read.
    blocked.add(name);
    saved = false;
    if (name === "history" && !enabled) {
      try {
        // Removal may still succeed when the storage quota prevents a write.
        window.localStorage.removeItem(preferences.history);
      } catch {
        // Storage is entirely unavailable. The in-memory refusal still applies.
      }
    }
  }
  if (name === "history" && !enabled) {
    const productsCleared = clearHistory("products");
    const searchesCleared = clearHistory("searches");
    saved = saved && productsCleared && searchesCleared;
  }
  window.dispatchEvent(new Event(change));
  return saved;
}

export function readHistory(kind: HistoryKind): string[] {
  if (!preferenceEnabled("history")) return [];
  try {
    const { key, max } = histories[kind];
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value)
      ? value.filter((entry): entry is string => typeof entry === "string").slice(0, max)
      : [];
  } catch {
    return [];
  }
}

export function rememberHistory(kind: HistoryKind, value: string): string[] {
  if (!preferenceEnabled("history")) return [];
  const item = kind === "searches" ? value.trim().slice(0, 120) : value;
  if (!item) return readHistory(kind);
  const { key, max } = histories[kind];
  const next = [
    item,
    ...readHistory(kind).filter((entry) =>
      kind === "searches" ? entry.toLowerCase() !== item.toLowerCase() : entry !== item,
    ),
  ].slice(0, max);
  try {
    if (!preferenceEnabled("history")) return [];
    window.localStorage.setItem(key, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function showSignupInvitation(pathname: string, loading: boolean, signedIn: boolean) {
  return pathname === "/" && !loading && !signedIn && preferenceEnabled("invitation");
}
