import type { OneLvLanguage } from "./marketplace-language";

/**
 * An order is only paid when its server-authoritative payment_status is paid.
 * Never infer payment success from Stripe redirect parameters.
 */
export type PaymentPresentation = {
  heading: string;
  description: string;
  kind: "success" | "error" | "neutral";
  verifiedPaid: boolean;
  canRetry: boolean;
  shouldPoll: boolean;
};

type PaymentInput = {
  demo: boolean;
  loading: boolean;
  orderFound: boolean;
  paymentStatus?: string | null;
  orderStatus?: string | null;
  language?: OneLvLanguage;
};

const messages = {
  demo: {
    EN: [
      "Demo checkout — no payment",
      "This was a demonstration. No real purchase or payment was completed.",
    ],
    FR: [
      "Commande de démonstration",
      "Il s’agit d’une démonstration. Aucun achat ni paiement réel n’a été effectué.",
    ],
    ES: [
      "Pedido de demostración",
      "Esta es una demostración. No se realizó ninguna compra ni pago real.",
    ],
  },
  loading: {
    EN: ["Checking order status…", "Confirming the order with the marketplace."],
    FR: ["Vérification de la commande…", "Nous vérifions votre commande auprès de 1LV."],
    ES: ["Verificando el pedido…", "Estamos verificando tu pedido con 1LV."],
  },
  unavailable: {
    EN: [
      "Order status unavailable",
      "The order or payment could not be verified. Check again or contact support.",
    ],
    FR: [
      "État de la commande indisponible",
      "Impossible de vérifier la commande ou le paiement. Réessayez ou communiquez avec le service à la clientèle.",
    ],
    ES: [
      "Estado del pedido no disponible",
      "No pudimos verificar el pedido o el pago. Vuelve a intentarlo o contacta con soporte.",
    ],
  },
  paid: {
    EN: ["Payment received — thank you!", "Your payment is confirmed."],
    FR: ["Paiement reçu, merci!", "Votre paiement est confirmé."],
    ES: ["¡Gracias por tu pago!", "Tu pago está confirmado."],
  },
  pending: {
    EN: [
      "Order received — payment pending",
      "Payment is not yet confirmed. Check its status before trying again.",
    ],
    FR: [
      "Commande reçue, paiement en attente",
      "Le paiement n’est pas encore confirmé. Vérifiez son état avant de réessayer.",
    ],
    ES: [
      "Pedido recibido, pago pendiente",
      "El pago aún no está confirmado. Comprueba su estado antes de volver a intentarlo.",
    ],
  },
  failed: {
    EN: [
      "Payment failed — order not paid",
      "No successful payment is recorded. You may retry if the order remains eligible.",
    ],
    FR: [
      "Échec du paiement",
      "Aucun paiement n’a été enregistré. Vous pouvez réessayer si la commande est toujours admissible.",
    ],
    ES: [
      "El pago falló",
      "No se registró ningún pago exitoso. Puedes volver a intentarlo si el pedido aún admite pagos.",
    ],
  },
  partially_refunded: {
    EN: [
      "Order partially refunded",
      "Part of your order has been refunded. Check your order for retained items and amounts.",
    ],
    FR: [
      "Commande partiellement remboursée",
      "Consultez votre commande pour vérifier les articles conservés et les montants remboursés.",
    ],
    ES: [
      "Pedido reembolsado parcialmente",
      "Consulta tu pedido para comprobar los artículos que conservas y los importes reembolsados.",
    ],
  },
  refunded: {
    EN: ["Payment refunded", "This order was refunded. Do not attempt to pay it again."],
    FR: [
      "Paiement remboursé",
      "Cette commande a été remboursée. Ne tentez pas de la payer à nouveau.",
    ],
    ES: ["Pago reembolsado", "Este pedido se ha reembolsado. No intentes pagarlo de nuevo."],
  },
  closed: {
    EN: ["Order no longer payable", "Start a new checkout if you still wish to order these items."],
    FR: [
      "Cette commande ne peut plus être payée",
      "Passez une nouvelle commande si vous souhaitez toujours acheter ces articles.",
    ],
    ES: [
      "Ya no puedes pagar este pedido",
      "Haz un nuevo pedido si todavía quieres comprar estos artículos.",
    ],
  },
  unknown: {
    EN: [
      "Payment status requires verification",
      "We cannot confirm payment. Check the order status again before proceeding.",
    ],
    FR: [
      "État du paiement à vérifier",
      "Nous ne pouvons pas confirmer le paiement. Vérifiez à nouveau l’état de la commande avant de continuer.",
    ],
    ES: [
      "Es necesario verificar el pago",
      "No podemos confirmar el pago. Vuelve a comprobar el estado del pedido antes de continuar.",
    ],
  },
} satisfies Record<string, Record<OneLvLanguage, [string, string]>>;

function paymentState(input: PaymentInput): keyof typeof messages {
  if (input.demo) return "demo";
  if (input.loading) return "loading";
  if (!input.orderFound) return "unavailable";

  const status = input.paymentStatus?.trim().toLowerCase();
  if (status === "paid" || status === "partially_refunded" || status === "refunded") return status;
  // Expired inventory reservations leave a failed payment on a cancelled order.
  if (
    ["expired", "cancelled", "canceled", "refunded"].includes(
      input.orderStatus?.trim().toLowerCase() ?? "",
    )
  )
    return "closed";
  switch (status) {
    case "unpaid":
    case "pending":
      return "pending";
    case "failed":
      return "failed";
    case "expired":
    case "cancelled":
    case "canceled":
      return "closed";
    default:
      return "unknown";
  }
}

export function getPaymentPresentation(input: PaymentInput): PaymentPresentation {
  const state = paymentState(input);
  const [heading, description] = messages[state][input.language ?? "EN"];
  const canRetry = state === "pending" || state === "failed";
  return {
    heading,
    description,
    kind: state === "paid" ? "success" : state === "failed" ? "error" : "neutral",
    verifiedPaid: state === "paid",
    canRetry,
    shouldPoll: canRetry || state === "unknown" || state === "unavailable",
  };
}
