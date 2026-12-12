import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { languageText } from "@/lib/marketplace-language";

export function PaymentBadge({ status }: { status: string }) {
  const t = languageText(useOneLvLanguage());
  const state = status.trim().toLowerCase();
  const neutral = "bg-muted text-muted-foreground";
  const labels = new Map([
    ["pending", t("Payment pending", "Paiement en attente", "Pago pendiente")],
    ["unpaid", t("Unpaid", "Non payé", "Sin pagar")],
    ["processing", t("Processing", "En traitement", "En proceso")],
    ["paid", t("Paid", "Payé", "Pagado")],
    ["failed", t("Payment failed", "Échec du paiement", "Pago fallido")],
    ["refunded", t("Refunded", "Remboursé", "Reembolsado")],
    ["partially_refunded", t("Partially refunded", "Partiellement remboursé", "Reembolso parcial")],
    ["expired", t("Expired", "Expiré", "Vencido")],
    ["cancelled", t("Cancelled", "Annulé", "Cancelado")],
  ]);
  const color =
    state === "paid"
      ? "bg-success/10 text-success"
      : state === "failed"
        ? "bg-destructive/10 text-destructive"
        : state === "pending" || state === "unpaid"
          ? "bg-deal/10 text-deal"
          : neutral;
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${color}`}>
      {labels.get(state === "canceled" ? "cancelled" : state) ??
        t("Unverified", "À vérifier", "Sin verificar")}
    </span>
  );
}

export function FulfillmentLabel({ status }: { status: string }) {
  const t = languageText(useOneLvLanguage());
  switch (status.trim().toLowerCase()) {
    case "pending":
      return t("Pending", "En attente", "Pendiente");
    case "processing":
      return t("Processing", "En traitement", "En proceso");
    case "shipped":
      return t("Shipped", "Expédié", "Enviado");
    case "delivered":
      return t("Delivered", "Livré", "Entregado");
    case "cancelled":
    case "canceled":
      return t("Cancelled", "Annulé", "Cancelado");
    case "refunded":
      return t("Refunded", "Remboursé", "Reembolsado");
    case "expired":
      return t("Expired", "Expiré", "Vencido");
    default:
      return t("Unverified", "À vérifier", "Sin verificar");
  }
}
