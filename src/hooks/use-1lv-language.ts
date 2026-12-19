import { useSyncExternalStore } from "react";
import { resolveLanguage, type OneLvLanguage } from "../lib/marketplace-language.ts";

export type { OneLvLanguage };

const key = "1lvca:lang";
const changeEvent = "1lvca:language-change";
let memoryChoice: OneLvLanguage | undefined;

export function readOneLvLanguage(): OneLvLanguage {
  if (typeof window === "undefined") return "EN";
  if (memoryChoice) return memoryChoice;
  let stored = null;
  try {
    stored = window.localStorage.getItem(key);
  } catch {
    // Private browsing can deny access even when localStorage exists.
  }
  const { languages, language } = window.navigator;
  return resolveLanguage(stored, [...(languages ?? []), language]);
}

export function setOneLvLanguage(language: OneLvLanguage) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, language);
    memoryChoice = undefined;
  } catch {
    memoryChoice = language;
  }
  window.dispatchEvent(new Event(changeEvent));
}

function subscribe(sync: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== key) return;
    memoryChoice = undefined;
    sync();
  };
  window.addEventListener(changeEvent, sync);
  window.addEventListener("languagechange", sync);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(changeEvent, sync);
    window.removeEventListener("languagechange", sync);
    window.removeEventListener("storage", onStorage);
  };
}

export function useOneLvLanguage(): OneLvLanguage {
  return useSyncExternalStore(subscribe, readOneLvLanguage, () => "EN" as const);
}
