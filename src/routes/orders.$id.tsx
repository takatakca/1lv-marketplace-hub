import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type MouseEvent } from "react";
import { toast } from "sonner";
import { AppLayout } from "@/components/AppLayout";
import { getOrderByNumber } from "@/services/checkout";
import { createPaymentIntent, isStripeConfigured } from "@/services/payments";
import { PaymentBadge, FulfillmentLabel } from "@/components/PaymentBadge";
import { StripePaymentForm } from "@/components/StripePaymentForm";
import { ReportProblem } from "@/components/ReportProblem";
import { formatLocalizedCAD, languageText } from "@/lib/marketplace-language";
import { getPaymentPresentation } from "@/lib/payment-status";
import { getGuestPaymentContext } from "@/services/guest-payment";
import { useAuth } from "@/hooks/use-auth";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";

export const Route = createFileRoute("/orders/$id")({ component: OrderDetail });

async function readOrder(number: string, owner: string | undefined) {
  const guest = owner ? null : getGuestPaymentContext(number);
  if (!owner && !guest) return null;
  const order = await getOrderByNumber(number, guest?.checkoutKey ?? null, owner);
  if (!order || order.order_number !== number || (guest && guest.orderId !== order.id)) return null;
  const { canRetry } = getPaymentPresentation({
    orderFound: true,
    loading: false,
    demo: false,
    orderStatus: order.status,
    paymentStatus: order.payment_status,
  });
  return {
    order,
    guestToken: guest?.token ?? null,
    canRetry: canRetry && Boolean(order.id && (owner || guest?.token)) && isStripeConfigured(),
  };
}

function OrderDetail() {
  const { id } = Route.useParams();
  const { user, loading } = useAuth();
  const t = languageText(useOneLvLanguage());
  const [refresh, setRefresh] = useState(0);
  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="break-words font-display text-2xl font-extrabold text-navy">
          {t("Order ", "Commande ", "Pedido ")}
          {id}
        </h1>
        {/* Discard details and payment forms immediately on refresh or identity changes. */}
        {loading ? (
          <p role="status">{t("Loading…", "Chargement…", "Cargando…")}</p>
        ) : (
          <OrderView
            key={JSON.stringify([id, user?.id, refresh])}
            number={id}
            owner={user?.id}
            reload={() => setRefresh((value) => value + 1)}
          />
        )}
      </div>
    </AppLayout>
  );
}

function OrderView({
  number,
  owner,
  reload,
}: {
  number: string;
  owner?: string;
  reload: () => void;
}) {
  const language = useOneLvLanguage();
  const t = languageText(language);
  const [view, setView] = useState<Awaited<ReturnType<typeof readOrder>>>();
  const [busy, setBusy] = useState(false);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void readOrder(number, owner)
      .then((result) => {
        if (active) setView(result);
      })
      .catch(() => {
        if (active) setView(null);
      });
    return () => {
      active = false;
    };
  }, [number, owner]);

  if (view === undefined) {
    return (
      <p role="status" className="mt-4 text-sm text-muted-foreground">
        {t("Loading…", "Chargement…", "Cargando…")}
      </p>
    );
  }

  const refreshButton = (
    <button
      type="button"
      onClick={reload}
      className="mt-3 text-sm font-semibold text-electric hover:underline"
    >
      {t("Check order again", "Vérifier de nouveau la commande", "Volver a verificar el pedido")}
    </button>
  );
  if (!view) {
    return (
      <div role="alert" className="mt-6 rounded-xl border border-border bg-card p-6">
        <p className="text-sm text-muted-foreground">
          {t(
            "We could not verify this order. Demo orders are not saved.",
            "Impossible de vérifier cette commande. Les commandes de démonstration ne sont pas enregistrées.",
            "No pudimos verificar este pedido. Los pedidos de demostración no se guardan.",
          )}
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          {t(
            "Use the original guest checkout session or sign in to the account that placed the order.",
            "Utilisez la session d’achat d’origine pour une commande passée sans compte ou connectez-vous au compte utilisé pour la commande.",
            "Usa la sesión original de compra como invitado o inicia sesión en la cuenta con la que hiciste el pedido.",
          )}
        </p>
        <div className="flex flex-wrap items-baseline gap-3">
          {refreshButton}
          <Link to="/orders" className="text-sm font-semibold text-electric hover:underline">
            {t("My orders", "Mes commandes", "Mis pedidos")}
          </Link>
          <Link to="/help" className="text-sm font-semibold text-electric hover:underline">
            {t("Help", "Aide", "Ayuda")}
          </Link>
        </div>
      </div>
    );
  }

  const { order, canRetry } = view;
  const onRetry = async (event: MouseEvent<HTMLButtonElement>) => {
    const button = event.currentTarget;
    if (!canRetry || busy || !order.id) return;
    setBusy(true);
    try {
      // A webhook may have settled the order since the initial render.
      const latest = await readOrder(number, owner);
      if (!button.isConnected) return;
      if (!latest?.canRetry || latest.order.id !== order.id) {
        setView(latest?.order.id === order.id ? latest : null);
        return;
      }
      const intent = await createPaymentIntent(order.id, latest.guestToken);
      if (!button.isConnected) return;
      if (intent.pending || !intent.clientSecret) {
        toast.message(
          t(
            "Payment unavailable. Checking order status…",
            "Paiement indisponible. Vérification de la commande…",
            "Pago no disponible. Verificando el pedido…",
          ),
        );
        reload();
      } else {
        setClientSecret(intent.clientSecret);
      }
    } catch {
      if (!button.isConnected) return;
      setView(null);
      toast.error(
        t(
          "Check the order before retrying.",
          "Vérifiez la commande avant de réessayer.",
          "Verifica el pedido antes de volver a intentarlo.",
        ),
      );
    } finally {
      if (button.isConnected) setBusy(false);
    }
  };
  return (
    <div className="mt-6 space-y-4">
      <div className="rounded-xl border border-border bg-card p-6">
        <div className="space-y-2 text-sm" aria-live="polite">
          <div className="flex flex-wrap justify-between gap-2">
            <span className="text-muted-foreground">
              {t("Fulfillment", "État de la commande", "Estado del pedido")}
            </span>
            <span className="font-semibold text-electric">
              <FulfillmentLabel status={order.status} />
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-muted-foreground">{t("Payment", "Paiement", "Pago")}</span>
            <PaymentBadge status={order.payment_status} />
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <span className="text-muted-foreground">{t("Total", "Total", "Total")}</span>
            <span className="font-bold text-navy">
              {formatLocalizedCAD(Number(order.total), language)}
            </span>
          </div>
        </div>
        {refreshButton}
        {canRetry &&
          (clientSecret ? (
            <div className="mt-4">
              <StripePaymentForm
                clientSecret={clientSecret}
                orderNumber={order.order_number}
                onCancel={reload}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={onRetry}
              disabled={busy}
              aria-busy={busy}
              className="mt-4 w-full rounded-md bg-electric px-4 py-2 text-sm font-bold text-electric-foreground disabled:opacity-60"
            >
              {busy
                ? t("Preparing…", "Préparation…", "Preparando…")
                : t("Retry payment", "Réessayer le paiement", "Reintentar el pago")}
            </button>
          ))}
      </div>
      <div className="rounded-xl border border-border bg-card p-6">
        <h2 className="mb-3 font-bold text-navy">{t("Items", "Articles", "Artículos")}</h2>
        <ul className="space-y-2 text-sm">
          {(order.order_items ?? []).map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap justify-between gap-2 border-b border-border pb-2 last:border-0"
            >
              <div className="min-w-0 break-words">
                <p className="font-medium text-navy">{item.title}</p>
                <p className="text-xs text-muted-foreground">
                  {t("Qty", "Qté", "Cantidad")} {item.quantity} ·{" "}
                  <FulfillmentLabel status={item.status} />
                  {item.tracking_number && (
                    <>
                      {" "}
                      · {item.carrier || t("Tracking", "Suivi", "Seguimiento")}{" "}
                      {item.tracking_number}
                    </>
                  )}
                </p>
              </div>
              <span className="font-semibold">
                {formatLocalizedCAD(Number(item.unit_price) * item.quantity, language)}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {owner && order.id && (
        <ReportProblem orderId={order.id} paymentStatus={order.payment_status} />
      )}
    </div>
  );
}
