import { createFileRoute, Link, Outlet, useChildMatches } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { EmptyState } from "@/components/EmptyState";
import { Package } from "lucide-react";
import { formatLocalizedCAD, languageText, localeFor } from "@/lib/marketplace-language";
import { PaymentBadge, FulfillmentLabel } from "@/components/PaymentBadge";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { useAuth } from "@/hooks/use-auth";
import { listMyOrders } from "@/services/checkout";

export const Route = createFileRoute("/orders")({
  component: Orders,
  head: () => ({ meta: [{ title: "My orders — 1LV.CA" }] }),
});

type OrderRow = Awaited<ReturnType<typeof listMyOrders>>[number];

function Orders() {
  const hasDetail = useChildMatches({ select: (matches) => matches.length > 0 });
  return hasDetail ? <Outlet /> : <OrdersList />;
}

function OrdersList() {
  const language = useOneLvLanguage();
  const t = languageText(language);
  const { user, loading } = useAuth();
  const userId = loading ? null : (user?.id ?? null);
  const [retryToken, setRetryToken] = useState(0);
  const [view, setView] = useState<{
    owner: string | null;
    orders: OrderRow[] | null;
    error: boolean;
  }>({ owner: null, orders: null, error: false });

  useEffect(() => {
    let active = true;
    if (!userId) {
      setView({ owner: null, orders: null, error: false });
      return () => {
        active = false;
      };
    }
    setView({ owner: userId, orders: null, error: false });
    void listMyOrders(userId)
      .then((rows) => {
        if (active) setView({ owner: userId, orders: rows, error: false });
      })
      .catch(() => {
        if (active) setView({ owner: userId, orders: null, error: true });
      });
    return () => {
      active = false;
    };
  }, [userId, retryToken]);

  // Never show a previous account's order rows while switching identities.
  const orders = view.owner === userId ? view.orders : null;
  const orderLoadError = view.owner === userId && view.error;

  if (loading) {
    return (
      <AppLayout>
        <div role="status" className="mx-auto max-w-5xl px-4 py-8 text-sm text-muted-foreground">
          {t("Loading…", "Chargement…", "Cargando…")}
        </div>
      </AppLayout>
    );
  }

  if (!user) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-3xl px-4 py-12">
          <EmptyState
            icon={Package}
            title={t(
              "Sign in to see your orders",
              "Connectez-vous pour voir vos commandes",
              "Inicia sesión para ver tus pedidos",
            )}
            actionLabel={t("Sign in", "Se connecter", "Iniciar sesión")}
            to="/login"
          />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="font-display text-3xl font-extrabold text-navy">
          {t("My orders", "Mes commandes", "Mis pedidos")}
        </h1>

        {orderLoadError ? (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-destructive/30 bg-destructive/5 p-5"
          >
            <p className="font-semibold text-navy">
              {t(
                "Your orders could not be loaded.",
                "Impossible de charger vos commandes.",
                "No se pudieron cargar tus pedidos.",
              )}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {t(
                "We could not verify your order history. No orders have been removed.",
                "Impossible de vérifier votre historique. Aucune commande n’a été supprimée.",
                "No pudimos verificar tu historial. No se ha eliminado ningún pedido.",
              )}
            </p>
            <button
              type="button"
              onClick={() => {
                setView({ owner: userId, orders: null, error: false });
                setRetryToken((value) => value + 1);
              }}
              className="mt-3 rounded-md bg-navy px-4 py-2 text-sm font-semibold text-white"
            >
              {t("Retry loading orders", "Réessayer", "Volver a cargar los pedidos")}
            </button>
          </div>
        ) : orders === null ? (
          <div role="status" className="mt-6 text-sm text-muted-foreground">
            {t("Loading orders…", "Chargement des commandes…", "Cargando los pedidos…")}
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              icon={Package}
              title={t("No orders yet", "Aucune commande pour le moment", "Todavía no hay pedidos")}
              description={t(
                "Your real 1LV.CA orders will appear here after checkout.",
                "Vos commandes sur 1LV.CA s’afficheront ici après le passage à la caisse.",
                "Tus pedidos de 1LV.CA aparecerán aquí después de finalizar la compra.",
              )}
              actionLabel={t("Start shopping", "Commencer à magasiner", "Empezar a comprar")}
              to="/categories"
            />
          </div>
        ) : (
          <ul className="mt-6 space-y-3">
            {orders.map((order) => {
              const items = (order.order_items ?? []) as Array<{
                id: string;
                title: string;
                quantity: number;
              }>;
              const count = items.reduce((sum, item) => sum + Number(item.quantity), 0);
              return (
                <li key={order.id} className="rounded-xl border border-border bg-card p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <Link
                        to="/orders/$id"
                        params={{ id: order.order_number }}
                        className="font-bold text-navy hover:text-electric"
                      >
                        {t("Order ", "Commande ", "Pedido ")}
                        {order.order_number}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {new Date(order.created_at).toLocaleDateString(localeFor(language))} ·{" "}
                        {count}{" "}
                        {count === 1
                          ? t("item", "article", "artículo")
                          : t("items", "articles", "artículos")}
                      </p>
                    </div>
                    <span className="rounded-full bg-electric/10 px-3 py-1 text-xs font-semibold text-electric">
                      <FulfillmentLabel status={order.status} />
                    </span>
                    <PaymentBadge status={order.payment_status} />
                    <span className="font-bold text-navy">
                      {formatLocalizedCAD(Number(order.total), language)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AppLayout>
  );
}
