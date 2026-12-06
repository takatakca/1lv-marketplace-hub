import { useEffect, useState } from "react";

export type OneLvLanguage = "EN" | "FR";

export function useOneLvLanguage(): OneLvLanguage {
  const [language, setLanguage] = useState<OneLvLanguage>("EN");

  useEffect(() => {
    const sync = () => {
      const stored = window.localStorage.getItem("1lvca:lang");
      setLanguage(stored === "FR" ? "FR" : "EN");
    };
    sync();
    window.addEventListener("1lvca:language-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("1lvca:language-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return language;
}
