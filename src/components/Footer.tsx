import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { languageText } from "@/lib/marketplace-language";
import { Link } from "@tanstack/react-router";
import { Logo } from "./Logo";

export function Footer() {
  const t = languageText(useOneLvLanguage());
  return (
    <footer className="mt-16 border-t border-border bg-navy text-navy-foreground">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-12 md:grid-cols-5">
        <div className="md:col-span-2">
          <Logo variant="light" />
          <p className="mt-3 max-w-xs text-sm text-white/70">
            {t(
              "Shop everyday essentials and unique finds from Canadian and international sellers on 1LV.CA.",
              "Trouvez des articles du quotidien et des trouvailles uniques auprès de vendeurs du Canada et d’ailleurs sur 1LV.CA.",
              "Encuentra artículos de uso diario y productos únicos de vendedores de Canadá y otros países en 1LV.CA.",
            )}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {["🇨🇦 CAD", "FR / EN / ES"].map((t) => (
              <span
                key={t}
                className="rounded-md border border-white/15 px-2 py-1 text-[11px] text-white/80"
              >
                {t}
              </span>
            ))}
          </div>
        </div>
        {[
          {
            title: t("Shop", "Magasiner", "Comprar"),
            links: [
              [t("Categories", "Catégories", "Categorías"), "/categories"],
              [t("Flash deals", "Offres éclair", "Ofertas relámpago"), "/deals"],
              [t("Trending", "Tendances", "Tendencias"), "/trending"],
              [t("New arrivals", "Nouveautés", "Novedades"), "/new-arrivals"],
              [t("Coupons", "Coupons", "Cupones"), "/coupons"],
              [t("Wishlist", "Favoris", "Favoritos"), "/wishlist"],
            ],
          },
          {
            title: t("Sell", "Vendre", "Vender"),
            links: [
              [t("Become a vendor", "Devenir vendeur", "Vender en 1LV"), "/become-a-vendor"],
              [
                t("Vendor pricing", "Tarifs des vendeurs", "Tarifas para vendedores"),
                "/vendor-pricing",
              ],
              [t("Vendor login", "Connexion vendeur", "Acceso para vendedores"), "/login"],
            ],
          },
          {
            title: t("Support", "Assistance", "Asistencia"),
            links: [
              [t("Help center", "Centre d’aide", "Centro de ayuda"), "/help"],
              [t("Shipping", "Livraison", "Envíos"), "/shipping"],
              [t("Returns", "Retours", "Devoluciones"), "/returns"],
              [t("Privacy", "Confidentialité", "Privacidad"), "/privacy"],
              [t("Terms", "Conditions d’utilisation", "Términos de uso"), "/terms"],
            ],
          },
        ].map((col) => (
          <div key={col.title}>
            <h4 className="mb-3 text-sm font-bold uppercase tracking-wider text-white">
              {col.title}
            </h4>
            <ul className="space-y-2 text-sm text-white/70">
              {col.links.map(([label, to]) => (
                <li key={label}>
                  <Link to={to} className="hover:text-electric">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-6 py-4 text-xs text-white/60 sm:flex-row">
          <span>
            © {new Date().getFullYear()} 1LV.CA —{" "}
            {t(
              "Made in Canada with care.",
              "Conçu avec soin au Canada.",
              "Creado con esmero en Canadá.",
            )}
          </span>
          <span>
            {t(
              "Prices in CAD · GST/QST/HST calculated at checkout",
              "Prix en CAD · TPS, TVQ et TVH calculées à la caisse",
              "Precios en CAD · GST, QST y HST calculados al pagar",
            )}
          </span>
        </div>
      </div>
    </footer>
  );
}
