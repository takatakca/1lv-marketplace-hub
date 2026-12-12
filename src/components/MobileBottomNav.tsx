import { Link, useLocation } from "@tanstack/react-router";
import {
  Home,
  LayoutGrid,
  Zap,
  ShoppingCart,
  User,
  LayoutDashboard,
  Package,
  ShoppingBag,
  Shield,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useCart } from "@/hooks/use-cart";
import { useAuth } from "@/hooks/use-auth";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { languageText } from "@/lib/marketplace-language";
import { isAdmin, isVendor } from "@/lib/roles";

type Item = { to: string; icon: LucideIcon; label: [string, string, string]; badgeCart?: boolean };

const customerItems: Item[] = [
  { to: "/", icon: Home, label: ["Home", "Accueil", "Inicio"] },
  { to: "/categories", icon: LayoutGrid, label: ["Browse", "Explorer", "Explorar"] },
  { to: "/deals", icon: Zap, label: ["Deals", "Offres", "Ofertas"] },
  { to: "/cart", icon: ShoppingCart, label: ["Cart", "Panier", "Carrito"], badgeCart: true },
  { to: "/account", icon: User, label: ["Account", "Compte", "Cuenta"] },
];

const vendorItems: Item[] = [
  { to: "/", icon: Home, label: ["Home", "Accueil", "Inicio"] },
  { to: "/vendor", icon: LayoutDashboard, label: ["Vendor", "Boutique", "Tienda"] },
  { to: "/vendor/orders", icon: ShoppingBag, label: ["Orders", "Commandes", "Pedidos"] },
  { to: "/vendor/products", icon: Package, label: ["Products", "Produits", "Productos"] },
  { to: "/account", icon: User, label: ["Account", "Compte", "Cuenta"] },
];

const adminItems: Item[] = [
  { to: "/", icon: Home, label: ["Home", "Accueil", "Inicio"] },
  { to: "/admin", icon: Shield, label: ["Admin", "Admin", "Admin"] },
  { to: "/admin/vendors", icon: LayoutDashboard, label: ["Vendors", "Vendeurs", "Vendedores"] },
  { to: "/admin/products", icon: Package, label: ["Products", "Produits", "Productos"] },
  { to: "/admin/orders", icon: ShoppingBag, label: ["Orders", "Commandes", "Pedidos"] },
];

export function MobileBottomNav() {
  const t = languageText(useOneLvLanguage());
  const { pathname } = useLocation();
  const { count } = useCart();
  const { roles } = useAuth();
  const items = isAdmin(roles) ? adminItems : isVendor(roles) ? vendorItems : customerItems;

  // Highlight only the most specific section for nested vendor and admin routes.
  const activeTo = items.reduce(
    (current, { to }) =>
      (pathname === to || pathname.startsWith(to + "/")) && to.length > current.length
        ? to
        : current,
    "",
  );

  return (
    <nav
      aria-label={t("Mobile navigation", "Navigation mobile", "Navegación móvil")}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-white/95 backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {items.map(({ to, icon: Icon, label, badgeCart }) => {
          const active = to === activeTo;
          return (
            <li key={to}>
              <Link
                to={to as never}
                activeOptions={{ exact: true }}
                aria-current={active ? (pathname === to ? "page" : "location") : undefined}
                className={`flex min-h-12 flex-col items-center gap-0.5 py-2 text-center text-[10px] font-medium focus-visible:outline-2 focus-visible:outline-electric ${
                  active ? "text-electric" : "text-muted-foreground"
                }`}
              >
                <span className="relative">
                  <Icon size={20} aria-hidden="true" />
                  {badgeCart && count > 0 && (
                    <span className="absolute -right-2 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-deal px-1 text-[9px] font-bold text-deal-foreground">
                      {count}
                    </span>
                  )}
                </span>
                <span className="max-w-full [overflow-wrap:anywhere]">{t(...label)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
