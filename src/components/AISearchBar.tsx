import { subscribePrivacy } from "@/lib/privacy-preferences";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import {
  categoryName,
  chipLabel,
  formatLocalizedCAD,
  languageText,
  localeFor,
} from "@/lib/marketplace-language";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { Search, Mic, MicOff, X, Clock, TrendingUp, Store, Tag } from "lucide-react";
import { cn } from "@/lib/utils";
import { parseSearchIntent, intentToSearchParams } from "@/lib/search-intent";
import {
  QUICK_CHIPS,
  TRENDING_SEARCHES,
  clearRecentSearches,
  enhanceSearchIntent,
  getRecentSearches,
  getSuggestions,
  pushRecentSearch,
  toSearchNavigation,
  type Suggestion,
} from "@/services/ai-search";
import { usePublicCatalog } from "@/hooks/use-public-catalog";
import { usePublicCategories } from "@/hooks/use-public-categories";
import { categories as demoCategoryMeta } from "@/lib/data";

type SpeechRecognitionResultLike = {
  0: { transcript: string };
};

type SpeechRecognitionEventLike = {
  results: ArrayLike<SpeechRecognitionResultLike>;
};

type SpeechRecognitionErrorEventLike = {
  error?: string;
};

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

function getRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as SpeechRecognitionWindow;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function AISearchBar({
  initialQuery = "",
  compact = false,
  className,
}: {
  initialQuery?: string;
  compact?: boolean;
  className?: string;
}) {
  const navigate = useNavigate();
  const language = useOneLvLanguage();
  const t = languageText(language);
  const suggestionsId = useId();
  const searchLabel = t("Search products", "Rechercher des produits", "Buscar productos");
  const voiceUnavailable = t(
    "Voice search not supported on this browser",
    "La recherche vocale n’est pas prise en charge par ce navigateur.",
    "Este navegador no admite la búsqueda por voz.",
  );
  const errors = {
    unsupported: voiceUnavailable,
    denied: t(
      "Microphone permission denied. Enable it in your browser settings.",
      "Accès au microphone refusé. Autorisez-le dans les paramètres du navigateur.",
      "Acceso al micrófono denegado. Actívalo en los ajustes del navegador.",
    ),
    silent: t(
      "No speech detected. Please try again.",
      "Aucune voix détectée. Réessayez.",
      "No se detectó voz. Inténtalo de nuevo.",
    ),
    failed: t(
      "Voice search failed. Please try again.",
      "La recherche vocale a échoué. Réessayez.",
      "La búsqueda por voz falló. Inténtalo de nuevo.",
    ),
    start: t(
      "Voice search could not start on this browser",
      "Impossible de lancer la recherche vocale sur ce navigateur.",
      "No se pudo iniciar la búsqueda por voz en este navegador.",
    ),
  };
  const { products: catalogProducts, vendors: catalogVendors, demo } = usePublicCatalog();
  const { categories: publicCategories } = usePublicCategories();
  const [q, setQ] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<keyof typeof errors | null>(null);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => setQ(initialQuery), [initialQuery]);

  useEffect(() => {
    setRecent(getRecentSearches());
    setVoiceSupported(!!getRecognitionCtor());
    return subscribePrivacy(() => setRecent(getRecentSearches()));
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  useEffect(() => () => recognitionRef.current?.stop(), []);

  const categorySuggestions = useMemo(
    () =>
      publicCategories.map((category) => {
        const meta = demoCategoryMeta.find((item) => item.slug === category.slug);
        return {
          slug: category.slug,
          name: categoryName(category, language),
          aliases:
            demo && meta
              ? meta.subcategories
              : publicCategories
                  .filter((item) => item.parent_slug === category.slug)
                  .map((item) => categoryName(item, language)),
          emoji: meta?.emoji ?? "📦",
        };
      }),
    [publicCategories, demo, language],
  );

  const suggestions = useMemo(
    () => getSuggestions(q, 8, catalogProducts, catalogVendors, categorySuggestions),
    [q, catalogProducts, catalogVendors, categorySuggestions],
  );
  const quickChips = demo
    ? QUICK_CHIPS
    : QUICK_CHIPS.filter((chip) => chip.label !== "Free shipping");

  const runSearch = async (raw: string) => {
    const term = raw.trim();
    setOpen(false);
    if (term) setRecent(pushRecentSearch(term));
    const intent = await enhanceSearchIntent(term);
    const params = intentToSearchParams(intent);
    const supportedParams = demo
      ? params
      : {
          ...params,
          freeShipping: false,
        };
    navigate({
      to: "/search",
      search: toSearchNavigation(supportedParams, term || undefined),
    });
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch(q);
  };

  const startVoice = () => {
    setVoiceError(null);
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setVoiceError("unsupported");
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    try {
      const rec = new Ctor();
      recognitionRef.current = rec;
      rec.lang = localeFor(language);
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (e) => {
        let transcript = "";
        for (let i = 0; i < e.results.length; i++) transcript += e.results[i][0].transcript;
        // Only the text transcript enters app state — no audio is recorded or stored.
        setQ(transcript.trim().slice(0, 200));
        setOpen(true);
      };
      rec.onerror = (e) => {
        const code = e?.error;
        setVoiceError(
          code === "not-allowed" || code === "service-not-allowed"
            ? "denied"
            : code === "no-speech"
              ? "silent"
              : "failed",
        );
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
        inputRef.current?.focus();
      };
      rec.start();
      setListening(true);
      setOpen(true);
    } catch {
      setVoiceError("start");
      setListening(false);
    }
  };

  const preview = q.trim() ? parseSearchIntent(q) : null;
  const hasSmart =
    !!preview &&
    (preview.maxPrice !== undefined ||
      preview.minPrice !== undefined ||
      (demo && preview.freeShipping) ||
      preview.canadian ||
      preview.sale ||
      preview.rating !== undefined);

  const go = (s: Suggestion) => {
    setOpen(false);
    if (s.kind === "product") navigate({ to: "/product/$slug", params: { slug: s.slug } });
    else if (s.kind === "category") navigate({ to: "/category/$slug", params: { slug: s.slug } });
    else navigate({ to: "/store/$slug", params: { slug: s.slug } });
  };

  return (
    <div
      ref={wrapRef}
      className={cn("relative w-full", className)}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          inputRef.current?.focus();
          setOpen(false);
        }
      }}
    >
      <form onSubmit={onSubmit} role="search" aria-label={searchLabel}>
        <div
          className={cn(
            "flex w-full overflow-hidden rounded-lg border border-border bg-white focus-within:border-electric focus-within:shadow-glow",
            listening && "border-electric shadow-glow",
          )}
        >
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            type="search"
            aria-controls={open ? suggestionsId : undefined}
            aria-label={searchLabel}
            placeholder={
              listening
                ? t("Listening…", "À l’écoute…", "Escuchando…")
                : compact
                  ? searchLabel + "…"
                  : t(
                      "Search products, stores or categories…",
                      "Rechercher des produits, boutiques ou catégories…",
                      "Buscar productos, tiendas o categorías…",
                    )
            }
            className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground sm:px-4 [&::-webkit-search-cancel-button]:appearance-none"
          />
          {q && (
            <button
              type="button"
              onClick={() => {
                setQ("");
                inputRef.current?.focus();
              }}
              aria-label={t("Clear search", "Effacer la recherche", "Borrar búsqueda")}
              className="grid w-9 place-items-center text-muted-foreground hover:text-navy"
            >
              <X size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={startVoice}
            aria-label={
              listening
                ? t(
                    "Stop voice search",
                    "Arrêter la recherche vocale",
                    "Detener la búsqueda por voz",
                  )
                : t("Search by voice", "Recherche vocale", "Buscar por voz")
            }
            aria-pressed={listening}
            className={cn(
              "grid w-11 place-items-center border-l border-border text-navy hover:bg-muted",
              listening && "animate-pulse bg-electric/10 text-electric",
            )}
          >
            {voiceSupported ? <Mic size={18} /> : <MicOff size={18} />}
          </button>
          <button
            type="submit"
            className="flex items-center gap-2 bg-electric px-3 text-sm font-semibold text-electric-foreground hover:opacity-90 sm:px-5"
            aria-label={t("Search", "Rechercher", "Buscar")}
          >
            <Search size={16} />{" "}
            <span className="hidden lg:inline">{t("Search", "Rechercher", "Buscar")}</span>
          </button>
        </div>
      </form>

      {(listening || voiceError) && (
        <p
          className={cn("mt-1 px-1 text-xs", voiceError ? "text-deal" : "text-electric")}
          role="status"
        >
          {voiceError
            ? errors[voiceError]
            : t(
                "Listening… speak now.",
                "À l’écoute… parlez maintenant.",
                "Escuchando… habla ahora.",
              )}
        </p>
      )}

      {open && (
        <div
          id={suggestionsId}
          role="group"
          aria-label={t(
            "Search suggestions",
            "Suggestions de recherche",
            "Sugerencias de búsqueda",
          )}
          className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-xl border border-border bg-white p-3 shadow-elevated"
        >
          {hasSmart && preview && (
            <p className="mb-2 rounded-md bg-muted px-3 py-2 text-xs text-navy">
              {t("Detected filters", "Filtres détectés", "Filtros detectados")}
              {" · "}
              <span className="font-semibold">
                {[
                  preview.query || t("all products", "tous les produits", "todos los productos"),
                  preview.maxPrice !== undefined
                    ? t("up to ", "jusqu’à ", "hasta ") +
                      formatLocalizedCAD(preview.maxPrice, language)
                    : null,
                  preview.minPrice !== undefined
                    ? t("from ", "à partir de ", "desde ") +
                      formatLocalizedCAD(preview.minPrice, language)
                    : null,
                  demo && preview.freeShipping
                    ? t("free shipping", "livraison gratuite", "envío gratis")
                    : null,
                  preview.canadian
                    ? t("Canadian sellers", "vendeurs canadiens", "vendedores de Canadá")
                    : null,
                  preview.rating
                    ? preview.rating.toLocaleString(localeFor(language)) +
                      t("+ stars", "+ étoiles", "+ estrellas")
                    : null,
                  preview.sale ? t("on sale", "en promotion", "en oferta") : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </p>
          )}

          {suggestions.length > 0 && (
            <div className="mb-2">
              {suggestions.filter((s) => s.kind === "category").length > 0 && (
                <p className="px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {t("Categories", "Catégories", "Categorías")}
                </p>
              )}
              {suggestions
                .filter((s) => s.kind === "category")
                .map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => go(s)}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-muted"
                  >
                    <Tag size={14} className="text-muted-foreground" /> {s.label}
                  </button>
                ))}

              {suggestions.filter((s) => s.kind === "store").length > 0 && (
                <p className="px-1 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {t("Stores", "Boutiques", "Tiendas")}
                </p>
              )}
              {suggestions
                .filter((s) => s.kind === "store")
                .map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => go(s)}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-muted"
                  >
                    <Store size={14} className="text-muted-foreground" /> {s.label}
                  </button>
                ))}

              {suggestions.filter((s) => s.kind === "product").length > 0 && (
                <p className="px-1 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {t("Products", "Produits", "Productos")}
                </p>
              )}
              {suggestions
                .filter((s) => s.kind === "product")
                .map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => go(s)}
                    className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-muted"
                  >
                    {"image" in s && s.image && (
                      <img
                        src={s.image}
                        alt=""
                        className="h-8 w-8 rounded object-cover"
                        loading="lazy"
                      />
                    )}
                    <span className="line-clamp-1 flex-1">{s.label}</span>
                    {"price" in s && (
                      <span className="text-xs font-semibold text-navy">
                        {formatLocalizedCAD(s.price, language)}
                      </span>
                    )}
                  </button>
                ))}
            </div>
          )}

          {recent.length > 0 && (
            <div className="mb-2">
              <div className="flex items-center justify-between px-1 pb-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {t("Recent", "Recherches récentes", "Recientes")}
                </p>
                <button
                  type="button"
                  onClick={() => setRecent(clearRecentSearches())}
                  className="text-[11px] text-muted-foreground hover:text-deal"
                >
                  {t("Clear", "Effacer", "Borrar")}
                </button>
              </div>
              {recent.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => void runSearch(r)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                >
                  <Clock size={14} className="text-muted-foreground" /> {r}
                </button>
              ))}
            </div>
          )}

          {demo && !q && (
            <div className="mb-2">
              <p className="px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {t("Trending", "Tendances", "Tendencias")}
              </p>
              {TRENDING_SEARCHES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => void runSearch(t)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                >
                  <TrendingUp size={14} className="text-muted-foreground" /> {t}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5 border-t border-border pt-2">
            {quickChips.map((chip) => (
              <Link
                key={chip.label}
                to="/search"
                search={toSearchNavigation(chip.search)}
                onClick={() => setOpen(false)}
                className="rounded-full border border-border px-2.5 py-1 text-xs text-navy hover:border-electric hover:text-electric"
              >
                {chipLabel(chip.label, language)}
              </Link>
            ))}
          </div>

          {!voiceSupported && (
            <p className="mt-2 px-1 text-[11px] text-muted-foreground">{voiceUnavailable}</p>
          )}
        </div>
      )}
    </div>
  );
}
