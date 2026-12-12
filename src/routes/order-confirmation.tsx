import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, AlertCircle, LifeBuoy } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { useCart } from "@/hooks/use-cart";
import { AppLayout } from "@/components/AppLayout";
import { getOrderByNumber } from "@/services/checkout";
import { createPaymentIntent, isStripeConfigured } from "@/services/payments";
import { PaymentBadge } from "@/components/PaymentBadge";
import { StripePaymentForm } from "@/components/StripePaymentForm";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { formatLocalizedCAD, languageText } from "@/lib/marketplace-language";
import { getPaymentPresentation } from "@/lib/payment-status";
import {
  clearGuestPaymentToken,
  getGuestPaymentContext,
  type GuestPaymentContext,
} from "@/services/guest-payment";

type Search = { order?: string; demo?: number };

export const Route = createFileRoute("/order-confirmation")({
  component: Confirmation,
  validateSearch: (s: Record<string, unknown>): Search => ({
    order: typeof s.order === "string" ? s.order : undefined,
    demo: Number(s.demo) ? 1 : 0,
  }),
  head: () => ({
    meta: [{ title: "Order status — 1LV.CA" }, { name: "referrer", content: "no-referrer" }],
  }),
});

function Confirmation() {
  const { order, demo } = Route.useSearch();
  const { user } = useAuth();
  // Drop all prior details and payment controls on identity or order changes.
  return <OrderStatus key={JSON.stringify([user?.id, order, demo])} order={order} demo={demo} />;
}

function OrderStatus({ order, demo }: Search) {
  const { refreshPaidCart, syncStatus } = useCart();
  const language = useOneLvLanguage();
  const t = languageText(language);
  const fulfillment = new Map([
    ["pending", t("Pending", "En attente", "Pendiente")],
    ["processing", t("Processing", "En traitement", "En proceso")],
    ["shipped", t("Shipped", "Expédiée", "Enviado")],
    ["delivered", t("Delivered", "Livrée", "Entregado")],
    ["cancelled", t("Cancelled", "Annulée", "Cancelado")],
    ["canceled", t("Cancelled", "Annulée", "Cancelado")],
    ["refunded", t("Refunded", "Remboursée", "Reembolsado")],
    ["expired", t("Expired", "Expirée", "Vencido")],
  ]);
  const [details, setDetails] = useState<Awaited<ReturnType<typeof getOrderByNumber>> | null>(null);
  const [guestContext, setGuestContext] = useState<GuestPaymentContext | null>(null);
  const [loading, setLoading] = useState(Boolean(order && !demo));
  const [refreshing, setRefreshing] = useState(false);
  const presentation = getPaymentPresentation({
    demo: Boolean(demo),
    loading,
    orderFound: Boolean(details),
    paymentStatus: details?.payment_status,
    orderStatus: details?.status,
    language,
  });
  const paymentVerified = presentation.verifiedPaid;

  useEffect(() => {
    if (!order || demo) return;
    let cancel = false;
    setDetails(null);
    setLoading(true);
    const context = getGuestPaymentContext(order);
    setGuestContext(context);
    getOrderByNumber(order, context?.checkoutKey ?? null)
      .then((d) => !cancel && setDetails(d))
      .catch(() => undefined)
      .finally(() => !cancel && setLoading(false));
    return () => {
      cancel = true;
    };
  }, [order, demo]);

  // Stripe may redirect before the signed webhook updates the order.
  // Query authoritative order state; never trust a redirect query flag.
  useEffect(() => {
    if (!order || demo || !presentation.shouldPoll) return;
    let active = true;
    let inFlight = false;
    let attempts = 0;
    const timer = window.setInterval(() => {
      if (!active || inFlight || attempts >= 12 || document.visibilityState === "hidden") return;
      attempts += 1;
      inFlight = true;
      const context = getGuestPaymentContext(order);
      void getOrderByNumber(order, context?.checkoutKey ?? null)
        .then((latest) => {
          if (active && latest) setDetails(latest);
        })
        .catch(() => {
          // Preserve last known state; manual refresh remains available.
        })
        .finally(() => {
          inFlight = false;
          if (attempts >= 12) window.clearInterval(timer);
        });
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [order, demo, presentation.shouldPoll]);

  const refreshStatus = async () => {
    if (!order || demo || refreshing) return;
    setRefreshing(true);
    try {
      const context = getGuestPaymentContext(order);
      const current = await getOrderByNumber(order, context?.checkoutKey ?? null);
      if (current) {
        setDetails(current);
        toast.message(
          getPaymentPresentation({
            demo: false,
            loading: false,
            orderFound: true,
            paymentStatus: current.payment_status,
            orderStatus: current.status,
            language,
          }).heading,
        );
      } else {
        toast.error(
          t(
            "We could not verify this order yet.",
            "Nous n’avons pas encore pu vérifier cette commande.",
            "Aún no pudimos verificar este pedido.",
          ),
        );
      }
    } catch {
      toast.error(
        t(
          "Unable to refresh order status. Please try again.",
          "Impossible de mettre à jour l’état de la commande. Réessayez.",
          "No se pudo actualizar el estado del pedido. Inténtalo de nuevo.",
        ),
      );
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (
      !demo &&
      order &&
      details?.order_number === order &&
      ["paid", "partially_refunded", "refunded"].includes(details.payment_status)
    ) {
      clearGuestPaymentToken(order);
    }
  }, [demo, order, details?.order_number, details?.payment_status]);

  useEffect(() => {
    if (
      demo ||
      syncStatus !== "ready" ||
      !paymentVerified ||
      !order ||
      !details?.id ||
      details.order_number !== order ||
      details.payment_status !== "paid"
    )
      return;
    void refreshPaidCart(details.id, details.order_number);
  }, [
    demo,
    order,
    paymentVerified,
    syncStatus,
    details?.id,
    details?.order_number,
    details?.payment_status,
    refreshPaidCart,
  ]);

  if (!order) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-2xl px-4 py-16 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-muted text-muted-foreground">
            <AlertCircle size={32} />
          </div>
          <h1 className="mt-5 font-display text-2xl font-extrabold text-navy">
            {t("No order to show", "Aucune commande à afficher", "No hay pedidos para mostrar")}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t(
              "We couldn't find an order reference. Browse the marketplace to start a new order.",
              "Numéro de commande introuvable. Parcourez la boutique pour passer une nouvelle commande.",
              "No encontramos un número de pedido. Explora la tienda para hacer un nuevo pedido.",
            )}
          </p>
          <Link
            to="/"
            className="mt-6 inline-block rounded-md bg-navy px-4 py-2.5 text-sm font-semibold text-navy-foreground hover:opacity-90"
          >
            {t("Back to home", "Retour à l’accueil", "Volver al inicio")}
          </Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div
          className={`mx-auto grid h-16 w-16 place-items-center rounded-full ${paymentVerified ? "bg-success/10 text-success" : presentation.kind === "error" ? "bg-destructive/10 text-destructive" : "bg-electric/10 text-electric"}`}
        >
          {paymentVerified ? <CheckCircle2 size={32} /> : <AlertCircle size={32} />}
        </div>
        <h1 className="mt-5 font-display text-3xl font-extrabold text-navy">
          {presentation.heading}
        </h1>
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          {presentation.description}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("Order ", "Commande ", "Pedido ")}
          <span className="break-all font-semibold text-navy">{order}</span>
          {demo ? (
            <>
              {" "}
              ·{" "}
              <span className="rounded bg-electric/10 px-1.5 py-0.5 text-[11px] font-semibold text-electric">
                {t("Demo", "Démo", "Demostración")}
              </span>
            </>
          ) : null}
        </p>

        {!demo && (
          <div className="mx-auto mt-6 max-w-md rounded-xl border border-border bg-card p-5 text-left">
            {loading ? (
              <p className="text-sm text-muted-foreground">
                {t("Loading order…", "Chargement de la commande…", "Cargando el pedido…")}
              </p>
            ) : details ? (
              <>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-muted-foreground">
                    {t("Total", "Total", "Total")}
                  </span>
                  <span className="text-lg font-bold text-navy">
                    {formatLocalizedCAD(Number(details.total), language)}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{t("Payment", "Paiement", "Pago")}</span>
                  <PaymentBadge status={details.payment_status} />
                </div>
                <div className="mt-1 flex justify-between text-sm">
                  <span className="text-muted-foreground">
                    {t("Fulfillment", "État de la commande", "Estado del pedido")}
                  </span>
                  <span className="font-semibold text-navy">
                    {fulfillment.get(details.status) ??
                      t("To verify", "À vérifier", "Por verificar")}
                  </span>
                </div>
                {details.payment_status !== "paid" && (
                  <button
                    type="button"
                    onClick={() => void refreshStatus()}
                    disabled={refreshing}
                    className="mt-3 text-xs font-semibold text-electric underline-offset-2 hover:underline disabled:opacity-60"
                  >
                    {refreshing
                      ? t(
                          "Checking payment status…",
                          "Vérification du paiement…",
                          "Verificando el pago…",
                        )
                      : t(
                          "Check payment status",
                          "Vérifier l’état du paiement",
                          "Verificar el estado del pago",
                        )}
                  </button>
                )}

                <div className="mt-4 rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">
                  <p className="font-semibold text-navy">
                    {t("Next steps", "Prochaines étapes", "Próximos pasos")}
                  </p>
                  {paymentVerified ? (
                    <p className="mt-1">
                      {t(
                        "Check My orders for shipping and tracking details.",
                        "Consultez vos commandes pour connaître les détails d’expédition et de suivi.",
                        "Consulta tus pedidos para ver los detalles de envío y seguimiento.",
                      )}
                    </p>
                  ) : presentation.canRetry ? (
                    <p className="mt-1">
                      {details.id && isStripeConfigured()
                        ? t(
                            "Payment is incomplete. You may retry below.",
                            "Le paiement est incomplet. Vous pouvez réessayer ci-dessous.",
                            "El pago está incompleto. Puedes volver a intentarlo a continuación.",
                          )
                        : t(
                            "Card payment is unavailable. Contact support before trying again.",
                            "Le paiement par carte est indisponible. Communiquez avec nous avant de réessayer.",
                            "El pago con tarjeta no está disponible. Contacta con soporte antes de volver a intentarlo.",
                          )}
                    </p>
                  ) : (
                    <p className="mt-1">{presentation.description}</p>
                  )}
                </div>

                {presentation.canRetry && details.id && isStripeConfigured() && (
                  <RetryPayment
                    key={details.id}
                    orderId={details.id}
                    orderNumber={order}
                    guestToken={guestContext?.token ?? null}
                  />
                )}
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  {t(
                    "We could not verify this order or its payment status. Check My Orders or contact support if the problem continues.",
                    "Nous n’avons pas pu vérifier cette commande ou son paiement. Consultez vos commandes ou communiquez avec nous si le problème persiste.",
                    "No pudimos verificar el pedido o el pago. Consulta tus pedidos o contacta con soporte si el problema persiste.",
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => void refreshStatus()}
                  disabled={refreshing}
                  className="text-xs font-semibold text-electric underline-offset-2 hover:underline disabled:opacity-60"
                >
                  {refreshing
                    ? t("Checking…", "Vérification…", "Verificando…")
                    : t(
                        "Try checking the order again",
                        "Vérifier de nouveau la commande",
                        "Volver a verificar el pedido",
                      )}
                </button>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <LifeBuoy size={14} />
              {t(
                "Need help? Reach us at ",
                "Besoin d’aide? Écrivez-nous à ",
                "¿Necesitas ayuda? Escríbenos a ",
              )}
              <a href="mailto:support@1lv.ca" className="text-electric hover:underline">
                support@1lv.ca
              </a>
            </div>
          </div>
        )}

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          <Link
            to="/orders"
            className="rounded-md bg-navy px-4 py-2.5 text-sm font-semibold text-navy-foreground hover:opacity-90"
          >
            {t("View my orders", "Voir mes commandes", "Ver mis pedidos")}
          </Link>
          <Link
            to="/"
            className="rounded-md border border-border px-4 py-2.5 text-sm font-semibold text-navy hover:bg-muted"
          >
            {t("Continue shopping", "Continuer à magasiner", "Seguir comprando")}
          </Link>
        </div>
      </div>
    </AppLayout>
  );
}

function RetryPayment({
  orderId,
  orderNumber,
  guestToken,
}: {
  orderId: string;
  orderNumber: string;
  guestToken: string | null;
}) {
  const t = languageText(useOneLvLanguage());
  const [busy, setBusy] = useState(false);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const retryUnavailable = t(
    "Check the order status before retrying. If the problem continues, contact support.",
    "Vérifiez l’état de la commande avant de réessayer. Si le problème persiste, communiquez avec nous.",
    "Verifica el estado del pedido antes de volver a intentarlo. Si el problema persiste, contacta con soporte.",
  );
  const onRetry = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const intent = await createPaymentIntent(orderId, guestToken);
      if (intent.pending || !intent.clientSecret) {
        // Only display known, translated outcomes. A retry response never confirms payment.
        const reason = intent.reason ?? "";
        const description =
          reason === "Order is already paid." ||
          reason.startsWith("Stripe already reports this payment as succeeded.")
            ? t(
                "Do not pay again. Refresh the order to confirm its status.",
                "Ne payez pas à nouveau. Actualisez la commande pour vérifier son état.",
                "No vuelvas a pagar. Actualiza el pedido para confirmar su estado.",
              )
            : reason.startsWith("This checkout reservation expired.")
              ? t(
                  "Your reservation expired. Return to the cart to start a new order.",
                  "Votre réservation a expiré. Retournez au panier pour passer une nouvelle commande.",
                  "Tu reserva venció. Vuelve al carrito para hacer un nuevo pedido.",
                )
              : reason === "This order can no longer accept payment."
                ? t(
                    "This order can no longer accept payment.",
                    "Cette commande ne peut plus être payée.",
                    "Ya no puedes pagar este pedido.",
                  )
                : retryUnavailable;
        toast.message(t("Payment unavailable", "Paiement indisponible", "Pago no disponible"), {
          description,
        });
      } else {
        setClientSecret(intent.clientSecret);
      }
    } catch {
      toast.error(retryUnavailable);
    } finally {
      setBusy(false);
    }
  };
  if (clientSecret) {
    return (
      <div className="mt-4">
        <StripePaymentForm
          clientSecret={clientSecret}
          orderNumber={orderNumber}
          onCancel={() => setClientSecret(null)}
        />
      </div>
    );
  }
  return (
    <button
      type="button"
      aria-busy={busy}
      onClick={onRetry}
      disabled={busy}
      className="mt-4 w-full rounded-md bg-electric px-4 py-2 text-sm font-bold text-electric-foreground disabled:opacity-60"
    >
      {busy
        ? t("Preparing…", "Préparation…", "Preparando…")
        : t("Retry payment", "Réessayer le paiement", "Reintentar el pago")}
    </button>
  );
}
