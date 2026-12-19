import { useEffect } from "react";
import { setOneLvLanguage, useOneLvLanguage } from "@/hooks/use-1lv-language";
import { languageText } from "@/lib/marketplace-language";

const languages = [
  ["FR", "Français"],
  ["EN", "English"],
  ["ES", "Español"],
] as const;

export function LanguageToggle() {
  const selected = useOneLvLanguage();
  useEffect(() => {
    document.documentElement.lang = selected.toLowerCase();
  }, [selected]);

  return (
    <div
      role="group"
      aria-label={languageText(selected)("Language", "Langue", "Idioma")}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-white/40 bg-navy p-0.5 text-xs"
    >
      {languages.map(([code, name]) => (
        <button
          key={code}
          type="button"
          lang={code.toLowerCase()}
          title={name}
          aria-label={name}
          aria-pressed={selected === code}
          onClick={() => setOneLvLanguage(code)}
          className="min-h-8 min-w-8 rounded px-1 font-bold text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white aria-pressed:bg-white aria-pressed:text-navy"
        >
          {code}
        </button>
      ))}
    </div>
  );
}
