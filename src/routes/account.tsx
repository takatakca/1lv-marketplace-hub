import { createFileRoute, Link } from "@tanstack/react-router";
import { AppLayout } from "@/components/AppLayout";
import { SavedShippingAddresses } from "@/components/SavedShippingAddresses";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { languageText } from "@/lib/marketplace-language";
import { useAuth } from "@/hooks/use-auth";
import { Package, Heart, Tag, Eye, Store, Shield, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/account")({
  component: Account,
  head: () => ({ meta: [{ title: "My account — 1LV.CA" }] }),
});

function Account() {
  const t = languageText(useOneLvLanguage());
  const { user, roles, signOut, loading } = useAuth();

  if (loading) {
    return (
      <AppLayout>
        <div className="grid h-96 place-items-center text-sm text-muted-foreground">
          {t("Loading…", "Chargement…", "Cargando…")}
        </div>
      </AppLayout>
    );
  }

  if (!user) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-md px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-extrabold text-navy">
            {t("You're not signed in", "Vous n’êtes pas connecté", "No has iniciado sesión")}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t(
              "Sign in to manage orders, wishlist and your account.",
              "Connectez-vous pour gérer vos commandes, vos favoris et vos adresses.",
              "Inicia sesión para gestionar pedidos, favoritos y direcciones.",
            )}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to="/login"
              className="rounded-md bg-electric px-5 py-2.5 text-sm font-semibold text-electric-foreground hover:opacity-90"
            >
              {t("Sign in", "Se connecter", "Iniciar sesión")}
            </Link>
            <Link
              to="/signup"
              className="rounded-md border border-border px-5 py-2.5 text-sm font-semibold text-navy hover:bg-muted"
            >
              {t("Create account", "Créer un compte", "Crear cuenta")}
            </Link>
          </div>
        </div>
      </AppLayout>
    );
  }

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const email =
    user.email && !user.email.toLowerCase().endsWith("@auth.1lv.ca") ? user.email : null;
  const displayName =
    (typeof meta.display_name === "string" && meta.display_name.trim()) ||
    email?.split("@")[0] ||
    t("Member", "Membre", "Miembro");
  const phone = (typeof meta.phone === "string" && meta.phone.trim()) || user.phone || "—";
  const roleNames = {
    customer: t("Customer", "Client", "Cliente"),
    vendor: t("Vendor", "Vendeur", "Vendedor"),
    admin: t("Administrator", "Administrateur", "Administrador"),
  };
  const googleLinked = (user.app_metadata?.providers ?? []).includes("google");
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="font-display text-3xl font-extrabold text-navy">
          {t("My account", "Mon compte", "Mi cuenta")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Welcome back", "Bonjour", "Hola")}, {displayName}.
        </p>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {/* Profile card */}
          <div className="rounded-xl border border-border bg-card p-5 md:col-span-1">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-electric text-base font-bold text-electric-foreground">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate font-bold text-navy">{displayName}</p>
                {email && <p className="truncate text-xs text-muted-foreground">{email}</p>}
              </div>
            </div>
            <dl className="mt-4 space-y-1.5 text-sm">
              <Row label={t("Email", "Courriel", "Correo electrónico")} value={email ?? "—"} />
              <Row label={t("Phone", "Téléphone", "Teléfono")} value={phone} />
              <Row
                label={t("Roles", "Rôles", "Roles")}
                value={
                  roles.length
                    ? roles.map((role) => roleNames[role]).join(", ")
                    : roleNames.customer
                }
                capitalize
              />
              <Row
                label="Google"
                value={
                  googleLinked ? (
                    <span className="inline-flex items-center gap-1 text-emerald-600">
                      <CheckCircle2 size={14} /> {t("Connected", "Connecté", "Conectado")}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      {t("Not connected", "Non connecté", "Sin conectar")}
                    </span>
                  )
                }
              />
            </dl>
            <button
              onClick={signOut}
              className="mt-4 w-full rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
            >
              {t("Sign out", "Se déconnecter", "Cerrar sesión")}
            </button>
          </div>

          {/* Shortcuts */}
          <div className="grid gap-3 md:col-span-2 md:grid-cols-2">
            <Shortcut
              to="/orders"
              icon={<Package size={18} />}
              title={t("Orders", "Commandes", "Pedidos")}
              desc={t(
                "Track and review your orders",
                "Suivre et consulter vos commandes",
                "Sigue y revisa tus pedidos",
              )}
            />
            <Shortcut
              to="/wishlist"
              icon={<Heart size={18} />}
              title={t("Saved items & searches", "Favoris et recherches", "Favoritos y búsquedas")}
              desc={t(
                "Saved products and new-match alerts",
                "Articles enregistrés et alertes de nouveautés",
                "Productos guardados y alertas de novedades",
              )}
            />
            <Shortcut
              to="/coupons"
              icon={<Tag size={18} />}
              title={t("Coupons", "Coupons", "Cupones")}
              desc={t(
                "Promo codes & savings",
                "Codes promotionnels et rabais",
                "Códigos y descuentos",
              )}
            />
            <RecentlyViewedShortcut />

            {roles.includes("vendor") && (
              <Link
                to="/vendor"
                className="md:col-span-2 flex items-center gap-3 rounded-xl border border-electric bg-electric/5 p-5 hover:bg-electric/10"
              >
                <Store size={18} className="text-electric" />
                <div className="flex-1">
                  <p className="font-bold text-electric">
                    {t("Vendor dashboard", "Espace vendeur", "Panel de vendedor")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "Manage your store, products and orders",
                      "Gérer votre boutique, vos produits et vos commandes",
                      "Gestiona tu tienda, tus productos y tus pedidos",
                    )}
                  </p>
                </div>
                <span className="text-electric">→</span>
              </Link>
            )}
            {roles.includes("admin") && (
              <Link
                to="/admin"
                className="md:col-span-2 flex items-center gap-3 rounded-xl border border-deal bg-deal/5 p-5 hover:bg-deal/10"
              >
                <Shield size={18} className="text-deal" />
                <div className="flex-1">
                  <p className="font-bold text-deal">
                    {t("Admin console", "Administration", "Administración")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "Marketplace operations",
                      "Gestion de la place de marché",
                      "Gestión del mercado",
                    )}
                  </p>
                </div>
                <span className="text-deal">→</span>
              </Link>
            )}
          </div>
        </div>
        <SavedShippingAddresses key={user.id} userId={user.id} />
      </div>
    </AppLayout>
  );
}

function Row({
  label,
  value,
  capitalize,
}: {
  label: string;
  value: React.ReactNode;
  capitalize?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={`min-w-0 truncate text-right font-medium text-navy ${capitalize ? "capitalize" : ""}`}
      >
        {value}
      </dd>
    </div>
  );
}

function Shortcut({
  to,
  icon,
  title,
  desc,
}: {
  to: string;
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <Link
      to={to as never}
      className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 hover:border-electric"
    >
      <span className="grid h-9 w-9 place-items-center rounded-lg bg-muted text-navy">{icon}</span>
      <div className="flex-1">
        <p className="text-sm font-bold text-navy">{title}</p>
        <p className="text-[11px] text-muted-foreground">{desc}</p>
      </div>
    </Link>
  );
}

function RecentlyViewedShortcut() {
  const t = languageText(useOneLvLanguage());
  return (
    <Link
      to="/"
      className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 hover:border-electric"
    >
      <span className="grid h-9 w-9 place-items-center rounded-lg bg-muted text-navy">
        <Eye size={18} />
      </span>
      <div className="flex-1">
        <p className="text-sm font-bold text-navy">
          {t("Recently viewed", "Vus récemment", "Vistos recientemente")}
        </p>
        <p className="text-[11px] text-muted-foreground">
          {t("Pick up where you left off", "Reprenez votre visite", "Continúa donde lo dejaste")}
        </p>
      </div>
    </Link>
  );
}
