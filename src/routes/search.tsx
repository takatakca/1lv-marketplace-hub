import * as Dialog from "@radix-ui/react-dialog";
import {
  categoryName,
  chipLabel,
  formatLocalizedCAD,
  languageText,
  localeFor,
} from "@/lib/marketplace-language";
import { createFileRoute, Link } from "@tanstack/react-router";
import { catalogSearchSchema } from "@/lib/catalog-search-schema";
import { useState, useMemo, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Filter,
  Search as SearchIcon,
  SlidersHorizontal,
  X,
  Sparkles,
  Bookmark,
} from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { AISearchBar } from "@/components/AISearchBar";
import { ProductGrid } from "@/components/ProductGrid";
import { EmptyState } from "@/components/EmptyState";
import { usePublicCategories } from "@/hooks/use-public-categories";
import { usePublicCatalog } from "@/hooks/use-public-catalog";
import { QUICK_CHIPS, toSearchNavigation } from "@/services/ai-search";
import { searchPublicCatalogProducts } from "@/services/public-catalog";
import { useAuth } from "@/hooks/use-auth";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { saveMySearch } from "@/services/saved-searches";
import { toast } from "sonner";

export const Route = createFileRoute("/search")({
  validateSearch: catalogSearchSchema,
  component: SearchPage,
  head: () => ({
    meta: [
      { title: "Search products — 1LV.CA Marketplace" },
      {
        name: "description",
        content:
          "Search live 1LV.CA marketplace products with price, category, Canadian seller and deal filters.",
      },
      { property: "og:title", content: "Search products — 1LV.CA" },
      {
        property: "og:description",
        content: "Smart, voice-enabled product search across Canadian and global vendors.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

type Sort = "relevance" | "price-asc" | "price-desc" | "rating" | "sold";
const SORTS: Sort[] = ["relevance", "price-asc", "price-desc", "rating", "sold"];
const PRICE_CEILING = 2000;

function SearchPage() {
  const sp = Route.useSearch();
  const navigate = Route.useNavigate();
  const { user } = useAuth();
  const language = useOneLvLanguage();
  const t = languageText(language);
  const filtersLabel = t("Filters", "Filtres", "Filtros");
  const maxPriceLabel = t("Maximum price", "Prix maximal", "Precio máximo");
  const categoryLabel = t("Category", "Catégorie", "Categoría");
  const queryClient = useQueryClient();
  const { products, demo, loading: catalogLoading } = usePublicCatalog();
  const { categories: publicCategories, loading: categoriesLoading } = usePublicCategories();
  const term = (sp.q ?? "").trim().toLowerCase();

  const safeSort: Sort = SORTS.includes(sp.sort as Sort) ? (sp.sort as Sort) : "relevance";
  const smartCategory = publicCategories.some((category) => category.slug === sp.category)
    ? sp.category
    : "";

  const [sort, setSort] = useState<Sort>(safeSort);
  const [maxPrice, setMaxPrice] = useState<number>(
    sp.maxPrice !== undefined ? Math.max(10, Math.min(PRICE_CEILING, sp.maxPrice)) : PRICE_CEILING,
  );
  const [minPrice, setMinPrice] = useState<number>(
    sp.minPrice !== undefined ? Math.max(0, sp.minPrice) : 0,
  );
  const [freeShip, setFreeShip] = useState(sp.freeShipping);
  const [minRating, setMinRating] = useState(Math.max(0, Math.min(5, sp.rating)));
  const [caOnly, setCaOnly] = useState(sp.canadian);
  const [saleOnly, setSaleOnly] = useState(sp.sale);
  const [category, setCategory] = useState(smartCategory);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const effectiveSort: Sort = sort;
  const canSaveSearch = Boolean(
    term.length >= 2 ||
    category ||
    minPrice > 0 ||
    maxPrice < PRICE_CEILING ||
    caOnly ||
    saleOnly ||
    minRating > 0,
  );
  const saveSearchMutation = useMutation({
    mutationFn: () =>
      saveMySearch(sp.q ?? "", {
        ...(category ? { category_slug: category } : {}),
        ...(minPrice > 0 ? { min_price: minPrice } : {}),
        max_price: maxPrice,
        ...(caOnly ? { canadian_only: true } : {}),
        ...(saleOnly ? { sale_only: true } : {}),
        ...(minRating > 0 ? { min_rating: minRating } : {}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["saved-searches", user?.id] });
      toast.success(
        t(
          "Search saved to your account.",
          "Recherche enregistrée dans votre compte.",
          "Búsqueda guardada en tu cuenta.",
        ),
      );
    },
    onError: () =>
      toast.error(
        t(
          "Could not save this search.",
          "Impossible d’enregistrer cette recherche.",
          "No se pudo guardar esta búsqueda.",
        ),
      ),
  });
  const quickChips = demo
    ? QUICK_CHIPS
    : QUICK_CHIPS.filter((chip) => chip.label !== "Free shipping");

  // Re-sync when the URL changes (new search submitted from the header).
  useEffect(() => {
    setSort(safeSort);
    setMaxPrice(
      sp.maxPrice !== undefined
        ? Math.max(10, Math.min(PRICE_CEILING, sp.maxPrice))
        : PRICE_CEILING,
    );
    setMinPrice(sp.minPrice !== undefined ? Math.max(0, sp.minPrice) : 0);
    setFreeShip(sp.freeShipping);
    setMinRating(Math.max(0, Math.min(5, sp.rating)));
    setCaOnly(sp.canadian);
    setSaleOnly(sp.sale);
    setCategory(smartCategory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    sp.q,
    sp.raw,
    sp.category,
    sp.minPrice,
    sp.maxPrice,
    sp.freeShipping,
    sp.canadian,
    sp.rating,
    sp.sale,
    sp.sort,
    smartCategory,
  ]);

  const liveSearchQuery = useQuery({
    queryKey: [
      "public-marketplace-search",
      term,
      category,
      minPrice,
      maxPrice,
      caOnly,
      saleOnly,
      minRating,
      effectiveSort,
    ],
    queryFn: () =>
      searchPublicCatalogProducts({
        query: term,
        categorySlug: category,
        minPrice,
        maxPrice,
        canadianOnly: caOnly,
        saleOnly,
        minRating,
        sort: effectiveSort,
        limit: 60,
      }),
    enabled: !demo && !catalogLoading,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });

  const results = useMemo(() => {
    if (!demo) return liveSearchQuery.data ?? [];

    let r = term
      ? products.filter((p) => p.title.toLowerCase().includes(term) || p.category.includes(term))
      : products;
    if (category) r = r.filter((p) => p.category === category);
    if (freeShip) {
      r = r.filter((p) => p.shipping === "free" || p.shipping === "fast");
    }
    if (minRating > 0) r = r.filter((p) => p.rating >= minRating);
    if (saleOnly) r = r.filter((p) => p.compareAt && p.compareAt > p.price);
    if (caOnly) {
      r = r.filter((p) => p.vendorCountry === "CA" || p.tags.includes("local"));
    }
    r = r.filter((p) => p.price <= maxPrice && p.price >= minPrice);

    switch (effectiveSort) {
      case "price-asc":
        r = [...r].sort((a, b) => a.price - b.price);
        break;
      case "price-desc":
        r = [...r].sort((a, b) => b.price - a.price);
        break;
      case "rating":
        r = [...r].sort((a, b) => b.rating - a.rating);
        break;
      case "sold":
        r = [...r].sort((a, b) => b.sold - a.sold);
        break;
    }
    return r;
  }, [
    products,
    demo,
    liveSearchQuery.data,
    term,
    effectiveSort,
    maxPrice,
    minPrice,
    freeShip,
    minRating,
    caOnly,
    saleOnly,
    category,
  ]);

  const searchLoading = catalogLoading || categoriesLoading || (!demo && liveSearchQuery.isPending);
  const searchError =
    !demo && liveSearchQuery.error instanceof Error ? liveSearchQuery.error.message : null;

  const selectedCategory = publicCategories.find((item) => item.slug === smartCategory);
  const smartBits = [
    sp.q || null,
    selectedCategory ? categoryName(selectedCategory, language) : null,
    sp.minPrice !== undefined
      ? t("from ", "à partir de ", "desde ") + formatLocalizedCAD(sp.minPrice, language)
      : null,
    sp.maxPrice !== undefined
      ? t("up to ", "jusqu’à ", "hasta ") + formatLocalizedCAD(sp.maxPrice, language)
      : null,
    demo && sp.freeShipping ? t("free shipping", "livraison gratuite", "envío gratis") : null,
    sp.canadian ? t("Canadian sellers", "vendeurs canadiens", "vendedores de Canadá") : null,
    sp.rating
      ? sp.rating.toLocaleString(localeFor(language)) + t("+ stars", "+ étoiles", "+ estrellas")
      : null,
    sp.sale ? t("on sale", "en promotion", "en oferta") : null,
  ].filter(Boolean);

  const hasSmart =
    sp.maxPrice !== undefined ||
    sp.minPrice !== undefined ||
    (demo && sp.freeShipping) ||
    sp.canadian ||
    sp.sale ||
    sp.rating > 0 ||
    !!smartCategory;

  const clearSmart = () =>
    navigate({
      search: {
        q: sp.q,
        raw: undefined,
        sort: "relevance",
        category: "",
        minPrice: undefined,
        maxPrice: undefined,
        freeShipping: false,
        canadian: false,
        sale: false,
        rating: 0,
      },
    });

  const renderFilters = (surface: "desktop" | "mobile") => (
    <div className="space-y-5 text-sm">
      <div>
        <p className="mb-2 font-semibold text-navy">{categoryLabel}</p>
        <select
          aria-label={categoryLabel}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full rounded-md border border-border bg-white px-2 py-1.5 text-xs text-navy outline-none focus:border-electric"
        >
          <option value="">
            {t("All categories", "Toutes les catégories", "Todas las categorías")}
          </option>
          {publicCategories.map((category) => (
            <option key={category.slug} value={category.slug}>
              {category.parent_slug ? "↳ " : ""}
              {categoryName(category, language)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <p className="mb-2 font-semibold text-navy">
          {maxPriceLabel} · {formatLocalizedCAD(maxPrice, language)}
        </p>
        <input
          type="range"
          min={10}
          max={PRICE_CEILING}
          step={10}
          value={maxPrice}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          className="w-full"
          aria-label={maxPriceLabel}
          aria-valuetext={formatLocalizedCAD(maxPrice, language)}
        />
      </div>
      {demo && (
        <div className="space-y-2">
          <p className="font-semibold text-navy">{t("Shipping", "Livraison", "Envíos")}</p>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={freeShip}
              onChange={(e) => setFreeShip(e.target.checked)}
            />
            {t("Free / fast shipping", "Livraison gratuite ou rapide", "Envío gratis o rápido")}
          </label>
        </div>
      )}
      <fieldset className="space-y-2">
        <legend className="font-semibold text-navy">
          {t("Verified rating", "Note vérifiée", "Calificación verificada")}
        </legend>
        {[0, 3, 4, 4.5].map((r) => (
          <label key={r} className="flex items-center gap-2 text-xs">
            <input
              type="radio"
              name={"rating-" + surface}
              checked={minRating === r}
              onChange={() => setMinRating(r)}
            />
            {r === 0
              ? t("Any", "Toutes", "Cualquiera")
              : r.toLocaleString(localeFor(language)) + t("+ stars", "+ étoiles", "+ estrellas")}
          </label>
        ))}
      </fieldset>
      <div className="space-y-2">
        <p className="font-semibold text-navy">{t("Vendor", "Vendeur", "Vendedor")}</p>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={caOnly} onChange={(e) => setCaOnly(e.target.checked)} />
          🇨🇦{" "}
          {t("Canadian vendors only", "Vendeurs canadiens uniquement", "Solo vendedores de Canadá")}
        </label>
      </div>
      <div className="space-y-2">
        <p className="font-semibold text-navy">{t("Promotions", "Promotions", "Promociones")}</p>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={saleOnly}
            onChange={(e) => setSaleOnly(e.target.checked)}
          />
          {t("On sale only", "En promotion uniquement", "Solo ofertas")}
        </label>
      </div>
    </div>
  );

  return (
    <AppLayout>
      <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <div className="mx-auto max-w-7xl px-4 py-6">
          <div className="relative z-30 mb-4">
            <AISearchBar initialQuery={sp.raw ?? sp.q} compact />
          </div>

          <h1 className="font-display text-2xl font-extrabold text-navy">
            {sp.q ? (
              <>
                {t("Results for ", "Résultats pour ", "Resultados de ")}
                <span className="break-words text-electric">{sp.q}</span>
              </>
            ) : (
              t("Browse all products", "Tous les produits", "Todos los productos")
            )}
          </h1>

          {hasSmart && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-electric/30 bg-electric/5 px-3 py-2 text-xs text-navy">
              <Sparkles size={14} className="text-electric" />
              <span>{smartBits.join(" · ")}</span>
              <button
                onClick={clearSmart}
                className="ml-auto font-semibold text-electric hover:underline"
              >
                {t(
                  "Clear smart filters",
                  "Retirer les filtres détectés",
                  "Quitar los filtros detectados",
                )}
              </button>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-1.5">
            {quickChips.map((chip) => (
              <Link
                key={chip.label}
                to="/search"
                search={toSearchNavigation(chip.search)}
                className="rounded-full border border-border bg-white px-2.5 py-1 text-xs text-navy hover:border-electric hover:text-electric"
              >
                {chipLabel(chip.label, language)}
              </Link>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="text-sm text-muted-foreground">
              {searchLoading
                ? t("Searching…", "Recherche…", "Buscando…")
                : results.length +
                  (results.length === 1
                    ? t(" product", " produit", " producto")
                    : t(" products", " produits", " productos"))}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Dialog.Trigger className="inline-flex items-center gap-1.5 rounded-md border border-border bg-white px-3 py-1.5 text-xs font-semibold text-navy lg:hidden">
                <SlidersHorizontal size={14} /> {filtersLabel}
              </Dialog.Trigger>
              <label className="inline-flex items-center gap-2 text-xs">
                <span className="text-muted-foreground">
                  {t("Sort:", "Trier par", "Ordenar por")}
                </span>
                <select
                  value={effectiveSort}
                  onChange={(e) => setSort(e.target.value as Sort)}
                  className="rounded-md border border-border bg-white px-2 py-1.5 text-xs font-medium text-navy outline-none focus:border-electric"
                >
                  <option value="relevance">{t("Relevance", "Pertinence", "Relevancia")}</option>
                  <option value="price-asc">
                    {t("Price: Low to High", "Prix croissant", "Menor precio")}
                  </option>
                  <option value="price-desc">
                    {t("Price: High to Low", "Prix décroissant", "Mayor precio")}
                  </option>
                  <option value="rating">{t("Top rated", "Mieux notés", "Mejor valorados")}</option>
                  <option value="sold">
                    {t("Best sellers", "Meilleures ventes", "Más vendidos")}
                  </option>
                </select>
              </label>
              {!demo &&
                canSaveSearch &&
                (user ? (
                  <button
                    type="button"
                    onClick={() => saveSearchMutation.mutate()}
                    disabled={saveSearchMutation.isPending}
                    className="inline-flex items-center gap-1.5 rounded-md bg-electric px-3 py-1.5 text-xs font-semibold text-electric-foreground disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Bookmark size={14} />
                    {saveSearchMutation.isPending
                      ? t("Saving…", "Enregistrement…", "Guardando…")
                      : t("Save search", "Enregistrer", "Guardar búsqueda")}
                  </button>
                ) : (
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1.5 rounded-md border border-electric px-3 py-1.5 text-xs font-semibold text-electric hover:bg-electric/5"
                  >
                    <Bookmark size={14} />
                    {t(
                      "Sign in to save",
                      "Connectez-vous pour enregistrer",
                      "Inicia sesión para guardar",
                    )}
                  </Link>
                ))}
            </div>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
            <aside className="hidden lg:block">
              <div className="sticky top-28 rounded-xl border border-border bg-card p-4">
                <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-muted-foreground">
                  <Filter size={14} /> {filtersLabel}
                </h2>
                {renderFilters("desktop")}
              </div>
            </aside>

            <div>
              {searchLoading ? (
                <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                  {t(
                    "Searching the live marketplace…",
                    "Recherche de produits…",
                    "Buscando productos…",
                  )}
                </div>
              ) : searchError ? (
                <EmptyState
                  icon={SearchIcon}
                  title={t(
                    "Search unavailable",
                    "Recherche indisponible",
                    "Búsqueda no disponible",
                  )}
                  description={t(
                    "The live marketplace search could not be loaded. Please try again.",
                    "Impossible de charger les résultats. Réessayez.",
                    "No se pudieron cargar los resultados. Inténtalo de nuevo.",
                  )}
                  actionLabel={t("Browse categories", "Voir les catégories", "Ver categorías")}
                  to="/categories"
                />
              ) : results.length > 0 ? (
                <ProductGrid products={results} cols={6} />
              ) : (
                <EmptyState
                  icon={SearchIcon}
                  title={t("No results", "Aucun résultat", "Sin resultados")}
                  description={t(
                    "Try a different keyword or browse our categories.",
                    "Essayez un autre mot-clé ou explorez nos catégories.",
                    "Prueba otra palabra clave o explora nuestras categorías.",
                  )}
                  actionLabel={t("Browse categories", "Voir les catégories", "Ver categorías")}
                  to="/categories"
                />
              )}
            </div>
          </div>
        </div>

        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
          <Dialog.Content
            className="fixed inset-y-0 right-0 z-50 w-80 max-w-[85vw] overflow-y-auto bg-white p-5"
            aria-describedby={undefined}
          >
            <div className="mb-4 flex items-center justify-between">
              <Dialog.Title className="font-bold text-navy">{filtersLabel}</Dialog.Title>
              <Dialog.Close
                aria-label={t("Close filters", "Fermer les filtres", "Cerrar filtros")}
                className="rounded-md p-2 hover:bg-muted"
              >
                <X size={20} />
              </Dialog.Close>
            </div>
            {renderFilters("mobile")}
            <Dialog.Close className="mt-6 w-full rounded-md bg-electric px-4 py-2.5 text-sm font-bold text-electric-foreground">
              {t("Show results", "Voir les résultats", "Ver resultados")} ({results.length})
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </AppLayout>
  );
}
