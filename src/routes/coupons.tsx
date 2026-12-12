import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BadgePercent, Clock3, Store, Truck, Zap } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { formatLocalizedCAD, languageText, localeFor } from "@/lib/marketplace-language";
import { usePublicMarketplaceSettings } from "@/hooks/use-marketplace-settings";
import { describePromotion, listPublicPromotions } from "@/services/promotions";

export const Route = createFileRoute("/coupons")({
  component: SavingsPage,
  head: () => ({
    meta: [
      { title: "Savings & promotions — 1LV.CA" },
      {
        name: "description",
        content: "Verified active promotions and current ways to save on 1LV.CA.",
      },
    ],
  }),
});

function SavingsPage() {
  const language = useOneLvLanguage();
  const t = languageText(language);
  const { settings, error: settingsError } = usePublicMarketplaceSettings();
  const threshold =
    !settingsError &&
    settings &&
    Number.isFinite(settings.free_shipping_threshold) &&
    settings.free_shipping_threshold >= 0
      ? formatLocalizedCAD(settings.free_shipping_threshold, language)
      : null;
  const offers = [
    {
      title: threshold
        ? t(
            `Free Canadian shipping from ${threshold}`,
            `Livraison gratuite au Canada dès ${threshold}`,
            `Envío gratis en Canadá desde ${threshold}`,
          )
        : t("Canadian shipping", "Livraison au Canada", "Envíos en Canadá"),
      detail: t(
        "Check standard shipping rates and eligibility before ordering.",
        "Vérifiez les frais et les conditions de livraison standard avant de commander.",
        "Consulta las tarifas y condiciones del envío estándar antes de hacer tu pedido.",
      ),
      action: t(
        "View shipping terms",
        "Voir les conditions de livraison",
        "Ver condiciones de envío",
      ),
      to: "/shipping" as const,
      icon: Truck,
    },
    {
      title: t("Current deals", "Offres du moment", "Ofertas actuales"),
      detail: t(
        "Browse marked-down products.",
        "Découvrez les articles à prix réduit.",
        "Explora productos con descuento.",
      ),
      action: t("Shop deals", "Voir les offres", "Ver ofertas"),
      to: "/deals" as const,
      icon: Zap,
    },
    {
      title: t("Canadian sellers", "Vendeurs canadiens", "Vendedores de Canadá"),
      detail: t(
        "Find products from Canadian stores.",
        "Trouvez des produits de boutiques canadiennes.",
        "Descubre productos de tiendas canadienses.",
      ),
      action: t(
        "Browse Canadian sellers",
        "Explorer les boutiques canadiennes",
        "Ver tiendas canadienses",
      ),
      to: "/search" as const,
      icon: Store,
    },
  ];

  const promotions = useQuery({
    queryKey: ["public-promotions"],
    queryFn: listPublicPromotions,
    retry: 1,
  });

  return (
    <AppLayout>
      <section className="bg-gradient-deal text-white">
        <div className="mx-auto max-w-7xl px-4 py-9">
          <p className="text-xs font-bold uppercase tracking-widest text-white/80">
            {t("Savings center", "Rabais et coupons", "Centro de descuentos")}
          </p>
          <h1 className="mt-1 flex items-center gap-2 font-display text-3xl font-extrabold">
            <BadgePercent size={27} />{" "}
            {t("Promotion codes", "Codes promotionnels", "Códigos promocionales")}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-white/85">
            {t(
              "Enter a code at checkout. Eligibility and savings are calculated when you order.",
              "Entrez un code à la caisse. Votre admissibilité et le rabais sont calculés au moment de la commande.",
              "Introduce un código al pagar. Verificamos los requisitos y calculamos el descuento al hacer el pedido.",
            )}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8">
        <div className="mb-8">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-electric">
                {t("Public codes", "Codes publics", "Códigos públicos")}
              </p>
              <h2 className="text-2xl font-extrabold text-navy">
                {t("Active marketplace promotions", "Promotions en cours", "Promociones activas")}
              </h2>
            </div>
            <Clock3 size={18} className="text-muted-foreground" />
          </div>

          {promotions.isPending ? (
            <div role="status" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <span className="sr-only">
                {t("Loading promotions…", "Chargement des promotions…", "Cargando promociones…")}
              </span>
              {[0, 1, 2].map((key) => (
                <div
                  key={key}
                  className="h-40 animate-pulse rounded-xl border border-border bg-muted/50"
                />
              ))}
            </div>
          ) : promotions.isError ? (
            <div role="alert" className="rounded-xl border border-border bg-card p-6 text-sm">
              <p>
                {t(
                  "Promotions could not be loaded.",
                  "Impossible de charger les promotions.",
                  "No se pudieron cargar las promociones.",
                )}
              </p>
              <button
                type="button"
                className="mt-3 rounded-md border px-4 py-2 font-semibold text-navy hover:bg-muted"
                disabled={promotions.isFetching}
                onClick={() => void promotions.refetch()}
              >
                {t("Try again", "Réessayer", "Reintentar")}
              </button>
            </div>
          ) : promotions.data.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">
              {t(
                "No public promotion codes are active right now.",
                "Aucun code promotionnel public n’est actif pour le moment.",
                "Por ahora no hay códigos promocionales públicos activos.",
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {promotions.data.map((promotion) => (
                <article
                  key={promotion.id}
                  className="rounded-xl border border-electric/20 bg-card p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="rounded-md bg-electric/10 px-2 py-1 font-mono text-sm font-black tracking-wider text-electric">
                      {promotion.code}
                    </span>
                    <BadgePercent size={18} className="text-electric" />
                  </div>
                  <h3 className="mt-4 text-lg font-extrabold text-navy">{promotion.name}</h3>
                  <p className="mt-1 font-semibold text-success">
                    {describePromotion(promotion, language)}
                  </p>
                  {promotion.description && (
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      {promotion.description}
                    </p>
                  )}
                  <div className="mt-4 space-y-1 text-[11px] text-muted-foreground">
                    {Number(promotion.min_order) > 0 && (
                      <p>
                        {t("Minimum order", "Commande minimale", "Pedido mínimo")}{" "}
                        {formatLocalizedCAD(promotion.min_order, language)}
                      </p>
                    )}
                    {promotion.first_order_only && (
                      <p>
                        {t(
                          "First paid order only",
                          "Première commande payée seulement",
                          "Solo en el primer pedido pagado",
                        )}
                      </p>
                    )}
                    {promotion.ends_at && (
                      <p>
                        {t("Ends", "Fin le", "Termina el")}{" "}
                        <time dateTime={promotion.ends_at}>
                          {new Date(promotion.ends_at).toLocaleString(localeFor(language), {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </time>
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {offers.map((offer) => {
            const Icon = offer.icon;
            return (
              <article
                key={offer.to}
                className="rounded-xl border border-border bg-card p-5 shadow-sm"
              >
                <span className="grid h-10 w-10 place-items-center rounded-lg bg-electric/10 text-electric">
                  <Icon size={19} />
                </span>
                <h2 className="mt-4 text-lg font-extrabold text-navy">{offer.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{offer.detail}</p>
                <Link
                  to={offer.to}
                  search={offer.to === "/search" ? { canadian: true } : undefined}
                  className="mt-4 inline-flex text-sm font-bold text-electric hover:underline"
                >
                  {offer.action} →
                </Link>
              </article>
            );
          })}
        </div>

        <div className="mt-8 rounded-xl border border-border bg-muted/40 p-5 text-sm">
          <p className="font-semibold text-navy">
            {t("How discounts work", "Application des rabais", "Cómo funcionan los descuentos")}
          </p>
          <p className="mt-1 text-muted-foreground">
            {t(
              "At checkout we check dates, minimums, usage limits, first-order rules and eligible products or sellers.",
              "À la caisse, nous vérifions les dates, les minimums, les limites d’utilisation, les conditions de première commande et les produits ou vendeurs admissibles.",
              "Al pagar verificamos las fechas, los mínimos, los límites de uso, las condiciones del primer pedido y los productos o vendedores elegibles.",
            )}
          </p>
        </div>
      </section>
    </AppLayout>
  );
}
