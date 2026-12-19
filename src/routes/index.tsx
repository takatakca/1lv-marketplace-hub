import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  Zap,
  TrendingUp,
  ShieldCheck,
  Truck,
  RefreshCw,
  Store,
  Star,
  ArrowRight,
  BadgePercent,
  Sparkles,
  MapPin,
  PackageCheck,
} from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { ProductGrid } from "@/components/ProductGrid";
import { ProductRail, SectionHead } from "@/components/ProductRail";
import { ProductImage } from "@/components/ProductImage";
import { CountdownTimer } from "@/components/CountdownTimer";
import { CouponStrip } from "@/components/CouponStrip";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { categories as demoCategoryMeta } from "@/lib/data";
import { usePublicCatalog } from "@/hooks/use-public-catalog";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { languageText, categoryName, formatLocalizedCAD } from "@/lib/marketplace-language";
import { usePublicMarketplaceSettings } from "@/hooks/use-marketplace-settings";
import { usePublicCategories } from "@/hooks/use-public-categories";
import {
  listPublicCatalogProductsForVendor,
  searchPublicCatalogProducts,
} from "@/services/public-catalog";

export const Route = createFileRoute("/")({
  component: Home,
  head: () => ({
    meta: [
      { title: "1LV.CA — Daily deals from Canadian & global vendors" },
      {
        name: "description",
        content:
          "Shop live marketplace products, active markdowns and Canadian sellers on 1LV.CA with protected checkout and returns on eligible items.",
      },
      { property: "og:title", content: "1LV.CA — Canada's deal marketplace" },
      {
        property: "og:description",
        content:
          "Live marketplace products, Canadian sellers, active markdowns and protected checkout.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

function Home() {
  const language = useOneLvLanguage();
  const t = languageText(language);
  const { settings } = usePublicMarketplaceSettings();
  const { products, vendors, demo, loading, error } = usePublicCatalog();
  const {
    categories: publicCategories,
    loading: categoriesLoading,
    error: categoriesError,
  } = usePublicCategories();
  const threshold = settings
    ? formatLocalizedCAD(settings.free_shipping_threshold, language)
    : null;

  const rootPublicCategories = publicCategories.filter((category) => category.parent_slug === null);
  const categoryRail = rootPublicCategories.length > 0 ? rootPublicCategories : publicCategories;

  const homeDealsQuery = useQuery({
    queryKey: ["public-marketplace-home", "deals"],
    queryFn: () =>
      searchPublicCatalogProducts({
        saleOnly: true,
        sort: "relevance",
        limit: 500,
      }),
    enabled: !demo && !loading,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });
  const homeTrendingQuery = useQuery({
    queryKey: ["public-marketplace-home", "trending"],
    queryFn: () =>
      searchPublicCatalogProducts({
        sort: "sold",
        limit: 24,
      }),
    enabled: !demo && !loading,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });
  const homeNewestQuery = useQuery({
    queryKey: ["public-marketplace-home", "newest"],
    queryFn: () =>
      searchPublicCatalogProducts({
        sort: "newest",
        limit: 24,
      }),
    enabled: !demo && !loading,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });
  const homeCanadianQuery = useQuery({
    queryKey: ["public-marketplace-home", "canadian"],
    queryFn: () =>
      searchPublicCatalogProducts({
        canadianOnly: true,
        sort: "newest",
        limit: 24,
      }),
    enabled: !demo && !loading,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });
  const homeBudgetQuery = useQuery({
    queryKey: ["public-marketplace-home", "under-25"],
    queryFn: () =>
      searchPublicCatalogProducts({
        maxPrice: 24.99,
        sort: "price-asc",
        limit: 12,
      }),
    enabled: !demo && !loading,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });

  const discounted = [
    ...(demo
      ? products.filter((p) => p.compareAt && p.compareAt > p.price)
      : (homeDealsQuery.data ?? [])),
  ].sort(
    (a, b) =>
      ((b.compareAt ?? b.price) - b.price) / (b.compareAt ?? b.price) -
      ((a.compareAt ?? a.price) - a.price) / (a.compareAt ?? a.price),
  );
  const maxDiscount = discounted.reduce((max, product) => {
    const compareAt = product.compareAt ?? product.price;
    if (compareAt <= product.price) return max;
    return Math.max(max, Math.round(((compareAt - product.price) / compareAt) * 100));
  }, 0);
  const flash = discounted;
  const trending = demo
    ? [...products].sort((a, b) => b.sold - a.sold)
    : (homeTrendingQuery.data ?? []);
  const local = demo
    ? products.filter((p) => p.vendorCountry === "CA" || p.tags.includes("local"))
    : (homeCanadianQuery.data ?? []);
  const newArrivals = demo
    ? [...products].sort(
        (a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
      )
    : (homeNewestQuery.data ?? []);
  const best = trending;
  const under25 = demo
    ? products.filter((p) => p.price < 25).slice(0, 4)
    : (homeBudgetQuery.data ?? []).slice(0, 4);
  const heroDeal = flash[0] ?? trending[0] ?? products[0];
  const tiles = products.slice(0, 3);
  const featuredVendorBase = vendors.slice(0, 4);
  const featuredVendorProductQueries = useQueries({
    queries: featuredVendorBase.map((vendor) => ({
      queryKey: ["public-marketplace-home", "vendor-products", vendor.slug],
      queryFn: () => listPublicCatalogProductsForVendor(vendor.slug, 3),
      enabled: !demo && !loading,
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      retry: 1,
    })),
  });
  const featuredVendors = featuredVendorBase.map((vendor, index) => ({
    vendor,
    items: demo
      ? products.filter((p) => p.vendorSlug === vendor.slug).slice(0, 3)
      : (featuredVendorProductQueries[index]?.data ?? []),
  }));
  const homeScopedLoading =
    !demo &&
    (homeDealsQuery.isPending ||
      homeTrendingQuery.isPending ||
      homeNewestQuery.isPending ||
      homeCanadianQuery.isPending ||
      homeBudgetQuery.isPending ||
      featuredVendorProductQueries.some((query) => query.isPending));
  const homeScopedError =
    !demo &&
    [
      homeDealsQuery.error,
      homeTrendingQuery.error,
      homeNewestQuery.error,
      homeCanadianQuery.error,
      homeBudgetQuery.error,
      ...featuredVendorProductQueries.map((query) => query.error),
    ].some(Boolean);

  return (
    <AppLayout>
      {(loading || categoriesLoading || homeScopedLoading) && (
        <div
          role="status"
          className="border-b border-border bg-muted/40 px-4 py-2 text-center text-xs text-muted-foreground"
        >
          {t(
            "Loading the live 1LV.CA marketplace…",
            "Chargement du catalogue 1LV.CA…",
            "Cargando el catálogo de 1LV.CA…",
          )}
        </div>
      )}
      {!loading && (error || categoriesError || homeScopedError) && (
        <div
          role="alert"
          className="border-b border-destructive/20 bg-destructive/5 px-4 py-2 text-center text-xs text-destructive"
        >
          {t("Live catalog unavailable.", "Catalogue indisponible.", "Catálogo no disponible.")}{" "}
          {demo
            ? t(
                "Showing authorized preview data.",
                "Aperçu des données autorisées.",
                "Mostrando datos de vista previa autorizados.",
              )
            : t(
                "Please try again shortly.",
                "Réessayez dans quelques instants.",
                "Vuelve a intentarlo en unos instantes.",
              )}
        </div>
      )}
      {!loading && !error && !demo && products.length === 0 && (
        <div className="border-b border-border bg-muted/40 px-4 py-3 text-center text-sm text-muted-foreground">
          {t(
            "No live products are published yet.",
            "Aucun produit n’est encore publié.",
            "Todavía no hay productos publicados.",
          )}
        </div>
      )}
      {/* ---------- HERO MERCHANDISING ---------- */}
      <section className="surface-3 border-b border-border">
        <div className="mx-auto max-w-7xl px-4 py-4 md:py-6">
          <div className="grid gap-3 lg:grid-cols-[1.55fr_1fr]">
            {/* Primary campaign */}
            <Link
              to="/deals"
              className="group relative overflow-hidden rounded-xl bg-gradient-hero p-5 text-white shadow-merch md:p-8"
            >
              <div className="relative z-10 max-w-md">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider backdrop-blur">
                  <Zap size={12} className="text-deal deal-pulse" />{" "}
                  {demo
                    ? t("Preview deal event", "Aperçu des offres", "Vista previa de ofertas")
                    : discounted.length > 0
                      ? t("Live marketplace savings", "Rabais en cours", "Descuentos vigentes")
                      : t("Live marketplace", "Place de marché", "Mercado en línea")}
                </span>
                <h1 className="mt-3 font-display text-3xl font-extrabold leading-[1.05] tracking-tight md:text-5xl">
                  {maxDiscount > 0
                    ? t(
                        `Up to ${maxDiscount}% off`,
                        `Jusqu’à ${maxDiscount} % de rabais`,
                        `Hasta un ${maxDiscount} % de descuento`,
                      )
                    : t("Daily marketplace picks", "Sélection du jour", "Selección del día")}
                  <br />
                  {t("Prices in CAD", "Prix en CAD", "Precios en CAD")}
                </h1>
                <p className="mt-3 text-sm text-white/80">
                  {threshold
                    ? t(
                        `Free shipping on eligible orders of ${threshold} or more.`,
                        `Livraison gratuite dès ${threshold} sur les commandes admissibles.`,
                        `Envío gratis en pedidos elegibles a partir de ${threshold}.`,
                      )
                    : t(
                        "Check shipping terms before you order.",
                        "Consultez les conditions de livraison avant de commander.",
                        "Consulta las condiciones de envío antes de hacer tu pedido.",
                      )}
                </p>
                <span className="mt-5 inline-flex items-center gap-2 rounded-md bg-deal px-5 py-2.5 text-sm font-bold text-deal-foreground transition group-hover:opacity-90">
                  {discounted.length > 0
                    ? t("Shop current deals", "Voir les offres", "Ver ofertas")
                    : t("Browse marketplace", "Explorer la boutique", "Explorar el mercado")}{" "}
                  <ArrowRight size={15} />
                </span>
                <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[11px] text-white/70">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck size={13} className="text-electric" />{" "}
                    {t("Buyer protection", "Protection des acheteurs", "Protección al comprador")}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Truck size={13} className="text-electric" />{" "}
                    {t(
                      "Canada-wide shipping",
                      "Livraison partout au Canada",
                      "Envíos a todo Canadá",
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <RefreshCw size={13} className="text-electric" />{" "}
                    {t(
                      "Returns on eligible items",
                      "Retours sur les articles admissibles",
                      "Devoluciones en artículos elegibles",
                    )}
                  </span>
                </div>
              </div>
              {heroDeal && (
                <div className="pointer-events-none absolute -bottom-6 -right-6 hidden h-64 w-64 rotate-6 overflow-hidden rounded-2xl border border-white/20 shadow-elevated md:block lg:h-72 lg:w-72">
                  <ProductImage src={heroDeal.images[0]} alt={heroDeal.title} zoom={false} eager />
                </div>
              )}
            </Link>

            {/* Supporting tiles */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-1 lg:grid-rows-3">
              {tiles.map((p, i) => (
                <Link
                  key={p.id}
                  to="/product/$slug"
                  params={{ slug: p.slug }}
                  className={`merch-card group flex items-center gap-3 overflow-hidden p-3 ${i === 2 ? "col-span-2 lg:col-span-1" : ""}`}
                >
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                    <ProductImage src={p.images[0]} alt={p.title} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-electric">
                      {p.compareAt && p.compareAt > p.price
                        ? t("Current markdown", "Rabais en cours", "Precio rebajado")
                        : p.sold > 0
                          ? t("Ordered on 1LV", "Commandé sur 1LV", "Pedido en 1LV")
                          : i === 0
                            ? t("New marketplace item", "Nouvel article", "Nuevo artículo")
                            : t(
                                "Marketplace item",
                                "Article du catalogue",
                                "Artículo del catálogo",
                              )}
                    </p>
                    <p className="line-clamp-2 text-sm font-semibold text-navy group-hover:text-electric">
                      {p.title}
                    </p>
                    <p className="mt-0.5 text-sm font-extrabold text-deal">
                      {formatLocalizedCAD(p.price, language)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- CATEGORY RAIL ---------- */}
      <section className="border-b border-border bg-background">
        <div className="mx-auto max-w-7xl px-2 py-4">
          <div className="scrollbar-hide flex gap-1 overflow-x-auto">
            {categoryRail.map((category) => {
              const meta = demoCategoryMeta.find((item) => item.slug === category.slug);
              return (
                <Link
                  key={category.slug}
                  to="/category/$slug"
                  params={{ slug: category.slug }}
                  className="group flex min-w-[76px] flex-col items-center gap-1.5 rounded-lg px-2 py-1.5 text-center transition hover:bg-muted"
                >
                  <div className="grid h-12 w-12 place-items-center rounded-full bg-gradient-to-br from-electric/12 to-deal/12 text-xl transition group-hover:shadow-merch">
                    {meta?.emoji ?? "📦"}
                  </div>
                  <span className="text-[11px] font-medium leading-tight text-navy group-hover:text-electric">
                    {categoryName(category, language)}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- MARKETPLACE COMMAND DECK ---------- */}
      <section className="border-b border-border bg-white">
        <div className="mx-auto max-w-7xl px-4 py-5">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-electric">
                {t("Live marketplace", "Place de marché", "Mercado en línea")}
              </p>
              <h2 className="font-display text-xl font-extrabold tracking-tight text-navy md:text-2xl">
                {t("Shop your way", "Magasinez à votre façon", "Compra a tu manera")}
              </h2>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
              <span className="rounded-full bg-muted px-2.5 py-1">
                {t("Live product feed", "Catalogue de produits", "Catálogo de productos")}
              </span>
              <span className="rounded-full bg-muted px-2.5 py-1">
                {t("Active seller feed", "Vendeurs actifs", "Vendedores activos")}
              </span>
              <span className="rounded-full bg-muted px-2.5 py-1">
                {t("CAD checkout", "Paiement en dollars canadiens", "Pago en dólares canadienses")}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <Link
              to="/deals"
              className="group rounded-xl border border-border bg-card p-4 shadow-merch transition hover:-translate-y-0.5 hover:border-deal/40 hover:shadow-merch-hover"
            >
              <div className="flex items-center justify-between">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-deal/10 text-deal">
                  <BadgePercent size={18} />
                </span>
                <ArrowRight
                  size={15}
                  className="text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-deal"
                />
              </div>
              <div className="mt-3 text-sm font-extrabold text-navy">
                {t("Current deals", "Offres du moment", "Ofertas actuales")}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {t("Active marketplace markdowns", "Rabais en vigueur", "Descuentos vigentes")}
              </div>
            </Link>

            <Link
              to="/trending"
              className="group rounded-xl border border-border bg-card p-4 shadow-merch transition hover:-translate-y-0.5 hover:border-electric/40 hover:shadow-merch-hover"
            >
              <div className="flex items-center justify-between">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-electric/10 text-electric">
                  <TrendingUp size={18} />
                </span>
                <ArrowRight
                  size={15}
                  className="text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-electric"
                />
              </div>
              <div className="mt-3 text-sm font-extrabold text-navy">
                {t("Best sellers", "Meilleures ventes", "Los más vendidos")}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {t(
                  "Ranked by recorded paid-unit sales",
                  "Classement selon les unités payées",
                  "Clasificación por unidades pagadas",
                )}
              </div>
            </Link>

            <Link
              to="/new-arrivals"
              className="group rounded-xl border border-border bg-card p-4 shadow-merch transition hover:-translate-y-0.5 hover:border-electric/40 hover:shadow-merch-hover"
            >
              <div className="flex items-center justify-between">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-electric/10 text-electric">
                  <Sparkles size={18} />
                </span>
                <ArrowRight
                  size={15}
                  className="text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-electric"
                />
              </div>
              <div className="mt-3 text-sm font-extrabold text-navy">
                {t("New arrivals", "Nouveautés", "Novedades")}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {t(
                  "Recently published marketplace items",
                  "Articles ajoutés récemment",
                  "Artículos recién publicados",
                )}
              </div>
            </Link>

            <Link
              to="/search"
              className="group rounded-xl border border-border bg-card p-4 shadow-merch transition hover:-translate-y-0.5 hover:border-success/40 hover:shadow-merch-hover"
            >
              <div className="flex items-center justify-between">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-success/10 text-success">
                  <MapPin size={18} />
                </span>
                <ArrowRight
                  size={15}
                  className="text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-success"
                />
              </div>
              <div className="mt-3 text-sm font-extrabold text-navy">
                {t("Canadian sellers", "Vendeurs canadiens", "Vendedores de Canadá")}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {t(
                  "Products from Canadian vendors",
                  "Produits de vendeurs du Canada",
                  "Productos de vendedores canadienses",
                )}
              </div>
            </Link>
          </div>

          <div className="mt-3 flex items-center gap-2 rounded-lg bg-navy px-3 py-2 text-[11px] text-white/80">
            <PackageCheck size={14} className="shrink-0 text-electric" />
            <span>
              {t(
                "Marketplace orders use server-validated pricing, inventory and payment totals before payment.",
                "Le serveur vérifie les prix, les stocks et le total avant le paiement.",
                "El servidor comprueba los precios, las existencias y el total antes del pago.",
              )}
            </span>
          </div>
        </div>
      </section>

      <CouponStrip />

      {/* ---------- FLASH DEALS ---------- */}
      <section className="surface-2 border-y border-border">
        <div className="mx-auto max-w-7xl px-4 py-7">
          <SectionHead
            eyebrow={
              demo
                ? t("Preview event", "Aperçu", "Vista previa")
                : t("Active markdowns", "Rabais en vigueur", "Descuentos vigentes")
            }
            title={t("⚡ Current deals", "⚡ Offres du moment", "⚡ Ofertas actuales")}
            action={t("Shop all deals", "Voir toutes les offres", "Ver todas las ofertas")}
            actionTo="/deals"
          >
            {demo ? <CountdownTimer /> : null}
          </SectionHead>
          <ProductGrid products={flash.slice(0, 6)} cols={6} />
        </div>
      </section>

      {/* ---------- VALUE PICKS ---------- */}
      <section className="mx-auto max-w-7xl px-4 py-7">
        <SectionHead
          eyebrow={t("Budget buys", "Petits prix", "Precios bajos")}
          title={t(
            "Value picks under $25",
            "Sélection à moins de 25 $",
            "Selección por menos de 25 CAD",
          )}
          action={t("More deals", "Autres offres", "Más ofertas")}
          actionTo="/deals"
        />
        <div className="grid gap-3 lg:grid-cols-[320px_1fr]">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
            {[
              {
                label: t("Under $10", "Moins de 10 $", "Menos de 10 CAD"),
                to: "/deals",
                tone: "bg-deal text-deal-foreground",
              },
              {
                label: t("Shipping terms", "Conditions de livraison", "Condiciones de envío"),
                to: "/shipping",
                tone: "bg-success text-success-foreground",
              },
              {
                label: t("Canadian sellers 🇨🇦", "Vendeurs canadiens 🇨🇦", "Vendedores de Canadá 🇨🇦"),
                to: "/search",
                tone: "bg-navy text-navy-foreground",
              },
              {
                label: t("New arrivals", "Nouveautés", "Novedades"),
                to: "/new-arrivals",
                tone: "bg-electric text-electric-foreground",
              },
            ].map((tile) => (
              <Link
                key={tile.to}
                to={tile.to as "/"}
                className={`flex items-center justify-between rounded-lg px-4 py-3 text-sm font-bold shadow-merch transition hover:opacity-90 ${tile.tone}`}
              >
                {tile.label} <ArrowRight size={15} />
              </Link>
            ))}
          </div>
          <ProductGrid products={under25} cols={4} />
        </div>
      </section>

      {/* ---------- TRENDING ---------- */}
      <section className="surface-2 border-y border-border">
        <div className="mx-auto max-w-7xl px-4 py-7">
          <SectionHead
            eyebrow={t("Rising fast", "En vedette", "Destacados")}
            title={t("Trending now", "Tendances du moment", "Tendencias actuales")}
            action={t("See ranking", "Voir le classement", "Ver clasificación")}
            actionTo="/trending"
          >
            <span className="hidden items-center gap-1 rounded-full bg-deal/10 px-2 py-1 text-[11px] font-bold text-deal sm:inline-flex">
              <TrendingUp size={12} />{" "}
              {t(
                "Based on marketplace sales",
                "Selon les ventes sur 1LV",
                "Según las ventas en 1LV",
              )}
            </span>
          </SectionHead>
          <ProductGrid products={trending.slice(0, 6)} cols={6} ranked />
        </div>
      </section>

      {/* ---------- FEATURED STORES ---------- */}
      <section className="mx-auto max-w-7xl px-4 py-7">
        <SectionHead
          eyebrow={t("Active sellers", "Vendeurs actifs", "Vendedores activos")}
          title={t("Marketplace stores", "Boutiques de la place de marché", "Tiendas del mercado")}
          action={t("Browse marketplace", "Explorer la boutique", "Explorar el mercado")}
          actionTo="/categories"
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {featuredVendors.map(({ vendor, items }) => (
            <div key={vendor.slug} className="merch-card group overflow-hidden">
              <div className="relative h-24 overflow-hidden bg-muted">
                <ProductImage
                  src={items[0]?.images[0]}
                  alt={t(
                    `${vendor.name} storefront`,
                    `Boutique de ${vendor.name}`,
                    `Tienda de ${vendor.name}`,
                  )}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-navy/80 to-transparent" />
                <div className="absolute bottom-2 left-2 flex items-center gap-2">
                  <div className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-electric text-sm font-extrabold text-white">
                    {vendor.name[0]}
                  </div>
                  <div className="text-white">
                    <div className="text-sm font-bold leading-tight">{vendor.name}</div>
                    {(vendor.rating > 0 || vendor.city) && (
                      <div className="flex items-center gap-1 text-[11px] text-white/85">
                        {vendor.rating > 0 && (
                          <>
                            <Star size={10} className="fill-warning text-warning" /> {vendor.rating}
                          </>
                        )}
                        {vendor.rating > 0 && vendor.city ? " · " : ""}
                        {vendor.city}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 p-2">
                {items.slice(0, 3).map((p) => (
                  <div
                    key={p.id}
                    className="relative aspect-square flex-1 overflow-hidden rounded-md bg-muted"
                  >
                    <ProductImage src={p.images[0]} alt={p.title} zoom={false} />
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between border-t border-border px-3 py-2">
                <span className="text-[11px] text-muted-foreground">
                  {items.length > 0
                    ? t("Live products available", "Produits disponibles", "Productos disponibles")
                    : t("Visit storefront", "Visiter la boutique", "Visitar tienda")}
                </span>
                <Link
                  to="/store/$slug"
                  params={{ slug: vendor.slug }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-electric hover:underline"
                >
                  <Store size={12} /> {t("Shop store", "Voir la boutique", "Ver tienda")}
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- NEW ARRIVALS RAIL ---------- */}
      <section className="surface-2 border-y border-border">
        <div className="mx-auto max-w-7xl px-4 py-7">
          <SectionHead
            eyebrow={t("Just landed", "Tout juste ajoutés", "Recién llegados")}
            title={t("New arrivals", "Nouveautés", "Novedades")}
            action={t("Browse new", "Voir les nouveautés", "Ver novedades")}
            actionTo="/new-arrivals"
          />
          <ProductRail products={newArrivals} />
        </div>
      </section>

      {/* ---------- CANADIAN SELLERS ---------- */}
      <section className="mx-auto max-w-7xl px-4 py-7">
        <SectionHead
          eyebrow={t("Canadian businesses", "Entreprises canadiennes", "Empresas canadienses")}
          title={t("Local Canadian sellers 🇨🇦", "Vendeurs canadiens 🇨🇦", "Vendedores de Canadá 🇨🇦")}
          action={t("Discover", "Découvrir", "Descubrir")}
          actionTo="/search"
        />
        <ProductGrid products={local.slice(0, 6)} cols={6} />
      </section>

      {/* ---------- BEST SELLERS ---------- */}
      <section className="surface-2 border-y border-border">
        <div className="mx-auto max-w-7xl px-4 py-7">
          <SectionHead
            eyebrow={t("Recorded sales", "Ventes enregistrées", "Ventas registradas")}
            title={t(
              "Most ordered products",
              "Articles les plus commandés",
              "Productos más pedidos",
            )}
            action={t("See ranking", "Voir le classement", "Ver clasificación")}
            actionTo="/trending"
          />
          <ProductRail products={best} />
        </div>
      </section>

      <RecentlyViewed />

      {/* ---------- RECOMMENDED FEED ---------- */}
      <section className="mx-auto max-w-7xl px-4 py-8">
        <SectionHead
          eyebrow={t("Keep browsing", "Poursuivez votre visite", "Sigue explorando")}
          title={t(
            "Explore more products",
            "Découvrez d’autres produits",
            "Descubre más productos",
          )}
        />
        <ProductGrid products={products} cols={6} />
        <div className="mt-6 text-center">
          <Link
            to="/search"
            className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-6 py-3 text-sm font-bold text-navy shadow-merch hover:border-electric hover:text-electric"
          >
            {t("Load more products", "Voir plus de produits", "Ver más productos")}{" "}
            <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {/* ---------- VENDOR CTA ---------- */}
      <section className="surface-ink bg-navy">
        <div className="mx-auto grid max-w-7xl items-center gap-6 px-4 py-10 text-white md:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-electric">
              {t("Sell on 1LV.CA", "Vendre sur 1LV.CA", "Vende en 1LV.CA")}
            </p>
            <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight md:text-3xl">
              {t(
                "Reach Canadian shoppers. Get paid in CAD.",
                "Trouvez des clients au Canada. Recevez vos paiements en dollars canadiens.",
                "Llega a clientes de Canadá. Cobra en dólares canadienses.",
              )}
            </h2>
            <p className="mt-2 max-w-lg text-sm text-white/70">
              {t(
                "Create listings, manage orders from one dashboard, and track eligible earnings and payout status in CAD.",
                "Publiez vos articles, gérez vos commandes et suivez vos revenus admissibles et vos versements en dollars canadiens.",
                "Publica artículos, gestiona pedidos y consulta tus ingresos elegibles y el estado de tus pagos en dólares canadienses.",
              )}
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row md:justify-end">
            <Link
              to="/become-a-vendor"
              className="rounded-md bg-electric px-6 py-3 text-center text-sm font-bold text-electric-foreground hover:opacity-90"
            >
              {t("Apply to sell", "Devenir vendeur", "Solicita ser vendedor")}
            </Link>
            <Link
              to="/vendor-pricing"
              className="rounded-md border border-white/25 px-6 py-3 text-center text-sm font-semibold hover:bg-white/10"
            >
              {t("See pricing", "Voir les tarifs", "Ver tarifas")}
            </Link>
          </div>
        </div>
      </section>
    </AppLayout>
  );
}
