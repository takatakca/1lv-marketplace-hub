import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { languageText, formatLocalizedCAD } from "@/lib/marketplace-language";
import { Link } from "@tanstack/react-router";
import { ArrowRight, BadgePercent, Store, Truck, Zap } from "lucide-react";
import { usePublicMarketplaceSettings } from "@/hooks/use-marketplace-settings";

export function CouponStrip() {
  const language = useOneLvLanguage();
  const t = languageText(language);
  const { settings } = usePublicMarketplaceSettings();
  const threshold = settings
    ? formatLocalizedCAD(settings.free_shipping_threshold, language)
    : null;
  const savings = [
    {
      label: threshold
        ? t("Free Canadian shipping", "Livraison gratuite au Canada", "Envío gratis en Canadá")
        : t("Canadian shipping", "Livraison au Canada", "Envíos a Canadá"),
      detail: threshold
        ? t(
            `Eligible orders from ${threshold}`,
            `Commandes admissibles dès ${threshold}`,
            `Pedidos elegibles desde ${threshold}`,
          )
        : t("See shipping terms", "Voir les conditions", "Ver condiciones"),
      to: "/shipping" as const,
      icon: Truck,
    },
    {
      label: t("Current deals", "Offres du moment", "Ofertas actuales"),
      detail: t(
        "Marked-down marketplace products",
        "Articles à prix réduit",
        "Productos con descuento",
      ),
      to: "/deals" as const,
      icon: Zap,
    },
    {
      label: t("Canadian sellers", "Vendeurs canadiens", "Vendedores de Canadá"),
      detail: t(
        "Shop local marketplace stores",
        "Découvrez les boutiques locales",
        "Descubre tiendas locales",
      ),
      to: "/search" as const,
      icon: Store,
    },
    {
      label: t("Savings center", "Rabais et coupons", "Centro de descuentos"),
      detail: t(
        "See current promotions",
        "Voir les promotions en cours",
        "Ver promociones actuales",
      ),
      to: "/coupons" as const,
      icon: BadgePercent,
    },
  ];

  return (
    <section
      className="mx-auto max-w-7xl px-4 py-4"
      aria-label={t("Ways to save", "Comment économiser", "Formas de ahorrar")}
    >
      <div className="scrollbar-hide flex gap-2 overflow-x-auto">
        {savings.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="group flex min-w-[220px] items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 shadow-sm transition hover:-translate-y-0.5 hover:border-electric/40 hover:shadow-merch"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-electric/10 text-electric">
                <Icon size={16} />
              </span>
              <div className="min-w-0 flex-1 text-xs">
                <div className="font-bold text-navy">{item.label}</div>
                <div className="text-[11px] text-muted-foreground">{item.detail}</div>
              </div>
              <ArrowRight
                size={14}
                className="text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-electric"
              />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
