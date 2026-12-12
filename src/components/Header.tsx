import * as Dialog from "@radix-ui/react-dialog";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { categoryName, formatLocalizedCAD, languageText } from "@/lib/marketplace-language";
import { Link } from "@tanstack/react-router";
import {
  ShoppingCart,
  User,
  Heart,
  Menu,
  X,
  ChevronDown,
  MapPin,
  PackageSearch,
  Store,
} from "lucide-react";
import { useState, useRef } from "react";
import { Logo } from "./Logo";
import { LanguageToggle } from "./LanguageToggle";
import { CategoryMegaMenu } from "./CategoryMegaMenu";
import { AISearchBar } from "./AISearchBar";
import { useCart } from "@/hooks/use-cart";
import { useAuth } from "@/hooks/use-auth";
import { canAccessAdmin, canAccessVendor } from "@/lib/roles";
import { categories as demoCategoryMeta } from "@/lib/data";
import { usePublicCategories } from "@/hooks/use-public-categories";
import { FREE_SHIPPING_THRESHOLD_CAD } from "@/lib/canada-commerce";
import { usePublicMarketplaceSettings } from "@/hooks/use-marketplace-settings";

export function Header() {
  const language = useOneLvLanguage();
  const t = languageText(language);
  const categoryButton = useRef<HTMLButtonElement>(null);
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { count } = useCart();
  const { user, roles, signOut } = useAuth();
  const showVendor = canAccessVendor(roles);
  const showAdmin = canAccessAdmin(roles);
  const { settings: marketplaceSettings } = usePublicMarketplaceSettings();
  const { categories: publicCategories } = usePublicCategories();
  const rootCategories = publicCategories.filter((category) => category.parent_slug === null);
  const navigationCategories = rootCategories.length > 0 ? rootCategories : publicCategories;
  const freeShippingThreshold =
    marketplaceSettings?.free_shipping_threshold ?? FREE_SHIPPING_THRESHOLD_CAD;

  const shipping = formatLocalizedCAD(freeShippingThreshold, language);
  return (
    <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
      {/* Top promo strip */}
      <div className="bg-navy text-navy-foreground">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-1.5 text-xs">
          <span className="hidden sm:inline">
            {t(
              "Canada · Free shipping on eligible orders from ",
              "Canada · Livraison gratuite sur les commandes admissibles dès ",
              "Canadá · Envío gratis en pedidos elegibles a partir de ",
            )}
            {shipping}
          </span>
          <span className="sm:hidden">
            {t("Checkout in CAD", "Paiement en CAD", "Pago en CAD")}
          </span>
          <div className="flex items-center gap-3">
            <Link
              to="/become-a-vendor"
              className="hidden font-medium hover:text-electric sm:inline"
            >
              {t("Sell on 1LV", "Vendre sur 1LV", "Vender en 1LV")}
            </Link>
            <Link to="/help" className="hidden hover:text-electric sm:inline">
              {t("Help", "Aide", "Ayuda")}
            </Link>
            <LanguageToggle />
          </div>
        </div>
      </div>

      {/* Main header */}
      <header className="sticky top-0 z-40 border-b border-border bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <Dialog.Trigger
            className="grid h-10 w-10 place-items-center rounded-md text-navy hover:bg-muted md:hidden"
            aria-label={t("Open menu", "Ouvrir le menu", "Abrir el menú")}
          >
            <Menu size={22} />
          </Dialog.Trigger>

          <Logo />

          <div className="hidden items-center gap-2 rounded-md px-2 py-1 text-navy xl:flex">
            <MapPin size={18} className="text-electric" />
            <div className="leading-tight">
              <div className="text-[10px] text-muted-foreground">
                {t("Shopping in", "Pays et devise", "País y moneda")}
              </div>
              <div className="text-xs font-bold">{t("Canada", "Canada", "Canadá")} · CAD</div>
            </div>
          </div>

          <div className="ml-2 hidden min-w-0 flex-1 lg:block">
            <AISearchBar />
          </div>

          <div className="ml-auto flex items-center gap-1">
            {user ? (
              <div className="hidden items-center gap-1 md:flex">
                <Link
                  to="/account"
                  className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-navy hover:bg-muted"
                >
                  <User size={16} /> {t("Account", "Compte", "Cuenta")}
                </Link>
                <Link
                  to="/orders"
                  className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-navy hover:bg-muted"
                >
                  <PackageSearch size={16} /> {t("Orders", "Commandes", "Pedidos")}
                </Link>
                {showVendor && (
                  <Link
                    to="/vendor"
                    className="rounded-md px-2 py-1.5 text-sm font-medium text-electric hover:bg-muted"
                  >
                    {t("Vendor", "Vendeur", "Vendedor")}
                  </Link>
                )}
                {showAdmin && (
                  <Link
                    to="/admin"
                    className="rounded-md px-2 py-1.5 text-sm font-medium text-deal hover:bg-muted"
                  >
                    {t("Admin", "Admin", "Administración")}
                  </Link>
                )}
                <button
                  onClick={signOut}
                  className="rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted"
                >
                  {t("Sign out", "Déconnexion", "Cerrar sesión")}
                </button>
              </div>
            ) : (
              <div className="hidden items-center gap-1 md:flex">
                <Link
                  to="/login"
                  className="rounded-md px-3 py-1.5 text-left leading-tight text-navy hover:bg-muted"
                >
                  <span className="block text-[10px] text-muted-foreground">
                    {t("Hello, sign in", "Connexion", "Inicia sesión")}
                  </span>
                  <span className="block text-xs font-bold">
                    {t("Account & orders", "Compte et commandes", "Cuenta y pedidos")}
                  </span>
                </Link>
                <Link
                  to="/signup"
                  className="rounded-md bg-navy px-3 py-2 text-xs font-bold text-navy-foreground hover:opacity-90"
                >
                  {t("Join 1LV", "S’inscrire", "Regístrate")}
                </Link>
              </div>
            )}
            <Link
              to="/wishlist"
              className="hidden rounded-md p-2 text-navy hover:bg-muted md:inline-flex"
              aria-label={t("Wishlist", "Favoris", "Favoritos")}
            >
              <Heart size={20} />
            </Link>
            <Link
              to="/cart"
              className="relative inline-flex rounded-md p-2 text-navy hover:bg-muted"
              aria-label={[t("Cart", "Panier", "Carrito"), count].join(", ")}
            >
              <ShoppingCart size={20} />
              {count > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-deal px-1 text-[10px] font-bold text-deal-foreground">
                  {count}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* Mobile search */}
        <div className="px-4 pb-3 lg:hidden">
          <AISearchBar compact />
        </div>

        {/* Category bar */}
        <div
          className="relative hidden border-t border-border md:block"
          onMouseLeave={() => setMegaOpen(false)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setMegaOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && megaOpen) {
              setMegaOpen(false);
              categoryButton.current?.focus();
            }
          }}
        >
          <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto whitespace-nowrap px-4">
            <button
              ref={categoryButton}
              aria-expanded={megaOpen}
              aria-controls={megaOpen ? "category-menu" : undefined}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") setMegaOpen(true);
              }}
              onClick={() => setMegaOpen((open) => !open)}
              className="flex items-center gap-1.5 px-3 py-2.5 text-sm font-semibold text-navy hover:text-electric"
            >
              <Menu size={16} />{" "}
              {t("All categories", "Toutes les catégories", "Todas las categorías")}{" "}
              <ChevronDown size={14} />
            </button>
            <CategoryMegaMenu open={megaOpen} />
            {navigationCategories.slice(0, 6).map((category) => (
              <Link
                key={category.slug}
                to="/category/$slug"
                params={{ slug: category.slug }}
                onMouseEnter={() => setMegaOpen(false)}
                className="px-3 py-2.5 text-sm text-navy/80 hover:text-electric"
              >
                {categoryName(category, language)}
              </Link>
            ))}
            <Link
              to="/deals"
              onMouseEnter={() => setMegaOpen(false)}
              className="px-3 py-2.5 text-sm font-semibold text-deal hover:underline"
            >
              ⚡ {t("Deals", "Offres", "Ofertas")}
            </Link>
            <Link
              to="/trending"
              onMouseEnter={() => setMegaOpen(false)}
              className="px-3 py-2.5 text-sm text-navy/80 hover:text-electric"
            >
              {t("Best sellers", "Meilleures ventes", "Más vendidos")}
            </Link>
            <Link
              to="/new-arrivals"
              onMouseEnter={() => setMegaOpen(false)}
              className="px-3 py-2.5 text-sm text-navy/80 hover:text-electric"
            >
              {t("New arrivals", "Nouveautés", "Novedades")}
            </Link>
            <Link
              to="/coupons"
              onMouseEnter={() => setMegaOpen(false)}
              className="px-3 py-2.5 text-sm text-navy/80 hover:text-electric"
            >
              {t("Coupons", "Coupons", "Cupones")}
            </Link>
            <Link
              to="/become-a-vendor"
              className="ml-auto px-3 py-2.5 text-sm font-medium text-deal hover:underline"
            >
              {t("Become a vendor →", "Devenir vendeur →", "Vender en 1LV →")}
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-50 w-80 max-w-[85vw] overflow-y-auto bg-white p-5"
        >
          <Dialog.Title className="sr-only">
            {t("Main menu", "Menu principal", "Menú principal")}
          </Dialog.Title>
          <div className="mb-6 flex items-center justify-between">
            <Logo />
            <Dialog.Close
              aria-label={t("Close menu", "Fermer le menu", "Cerrar el menú")}
              className="rounded-md p-2 hover:bg-muted"
            >
              <X size={22} />
            </Dialog.Close>
          </div>
          <div className="mb-4">
            <LanguageToggle />
          </div>
          <nav
            className="space-y-1"
            onClick={(event) => {
              if (event.target instanceof Element && event.target.closest("a"))
                setMobileOpen(false);
            }}
          >
            {!user && (
              <>
                <Link
                  to="/login"
                  className="block rounded-md px-3 py-2 font-medium text-navy hover:bg-muted"
                >
                  {t("Sign in", "Se connecter", "Iniciar sesión")}
                </Link>
                <Link
                  to="/signup"
                  className="block rounded-md px-3 py-2 font-medium text-navy hover:bg-muted"
                >
                  {t("Create account", "Créer un compte", "Crear cuenta")}
                </Link>
                <div className="my-2 border-t border-border" />
              </>
            )}
            {user && (
              <>
                <Link
                  to="/account"
                  className="block rounded-md px-3 py-2 font-medium text-navy hover:bg-muted"
                >
                  {t("Account", "Compte", "Cuenta")}
                </Link>
                {showVendor && (
                  <Link
                    to="/vendor"
                    className="block rounded-md px-3 py-2 font-medium text-navy hover:bg-muted"
                  >
                    {t("Vendor", "Vendeur", "Vendedor")}
                  </Link>
                )}
                {showAdmin && (
                  <Link
                    to="/admin"
                    className="block rounded-md px-3 py-2 font-medium text-navy hover:bg-muted"
                  >
                    {t("Admin", "Admin", "Administración")}
                  </Link>
                )}
                <button
                  type="button"
                  className="rounded-md px-3 py-2 text-sm text-navy hover:bg-muted"
                  onClick={() => {
                    setMobileOpen(false);
                    void signOut();
                  }}
                >
                  {t("Sign out", "Déconnexion", "Cerrar sesión")}
                </button>
              </>
            )}
            <p className="px-3 pt-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {t("Categories", "Catégories", "Categorías")}
            </p>
            {navigationCategories.map((category) => {
              const meta = demoCategoryMeta.find((item) => item.slug === category.slug);
              return (
                <Link
                  key={category.slug}
                  to="/category/$slug"
                  params={{ slug: category.slug }}
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-md px-3 py-2 text-sm text-navy hover:bg-muted"
                >
                  {meta?.emoji ?? "📦"} {categoryName(category, language)}
                </Link>
              );
            })}
            <div className="my-2 border-t border-border" />
            <p className="px-3 pt-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {t("Shop", "Magasiner", "Comprar")}
            </p>
            <Link
              to="/deals"
              className="block rounded-md px-3 py-2 text-sm font-semibold text-deal hover:bg-muted"
            >
              ⚡ {t("Current deals", "Offres du moment", "Ofertas actuales")}
            </Link>
            <Link
              to="/trending"
              className="block rounded-md px-3 py-2 text-sm text-navy hover:bg-muted"
            >
              {t("Best sellers", "Meilleures ventes", "Más vendidos")}
            </Link>
            <Link
              to="/new-arrivals"
              className="block rounded-md px-3 py-2 text-sm text-navy hover:bg-muted"
            >
              {t("New arrivals", "Nouveautés", "Novedades")}
            </Link>
            <Link
              to="/wishlist"
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-navy hover:bg-muted"
            >
              <Heart size={15} /> {t("Wishlist", "Favoris", "Favoritos")}
            </Link>
            {user && (
              <Link
                to="/orders"
                className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-navy hover:bg-muted"
              >
                <PackageSearch size={15} /> {t("Orders", "Commandes", "Pedidos")}
              </Link>
            )}
            <div className="my-2 border-t border-border" />
            <Link
              to="/become-a-vendor"
              className="flex items-center gap-2 rounded-md px-3 py-2 font-medium text-deal"
            >
              <Store size={15} /> {t("Become a vendor", "Devenir vendeur", "Vender en 1LV")}
            </Link>
            <Link
              to="/help"
              className="block rounded-md px-3 py-2 text-sm text-navy hover:bg-muted"
            >
              {t("Help center", "Centre d’aide", "Centro de ayuda")}
            </Link>
          </nav>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
