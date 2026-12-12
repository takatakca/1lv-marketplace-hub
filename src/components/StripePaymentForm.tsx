import { useEffect, useState } from "react";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { Lock } from "lucide-react";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { languageText } from "@/lib/marketplace-language";

let stripePromise: Promise<Stripe | null> | null = null;
function getStripe() {
  const pk = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined;
  if (!pk) return null;
  if (!stripePromise) stripePromise = loadStripe(pk);
  return stripePromise;
}

type Props = {
  clientSecret: string;
  orderNumber: string;
  onCancel?: () => void;
};

export function StripePaymentForm({ clientSecret, orderNumber, onCancel }: Props) {
  const language = useOneLvLanguage();
  const t = languageText(language);
  const locale = language === "FR" ? "fr-CA" : language === "ES" ? "es-419" : "en-CA";
  const [ready, setReady] = useState<Stripe | null>();
  useEffect(() => {
    let active = true;
    Promise.resolve(getStripe()).then(
      (stripe) => {
        if (active) setReady(stripe);
      },
      () => {
        if (active) setReady(null);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  if (ready === undefined) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t(
          "Loading payment form…",
          "Chargement du formulaire de paiement…",
          "Cargando el formulario de pago…",
        )}
      </p>
    );
  }

  if (!ready) {
    return (
      <div className="space-y-3">
        <p
          role="alert"
          className="rounded-md border border-border bg-muted/30 p-4 text-sm text-muted-foreground"
        >
          {t(
            "The payment form couldn’t load. Payment is still pending.",
            "Le formulaire de paiement n’a pas pu être chargé. Le paiement reste en attente.",
            "No se pudo cargar el formulario de pago. El pago sigue pendiente.",
          )}
        </p>
        {onCancel && (
          <button
            type="button"
            className="font-semibold text-electric hover:underline"
            onClick={onCancel}
          >
            {t("Back to order", "Retour à la commande", "Volver al pedido")}
          </button>
        )}
      </div>
    );
  }

  return (
    <Elements stripe={ready} options={{ clientSecret, locale, appearance: { theme: "stripe" } }}>
      <InnerForm orderNumber={orderNumber} onCancel={onCancel} />
    </Elements>
  );
}

function InnerForm({ orderNumber, onCancel }: { orderNumber: string; onCancel?: () => void }) {
  const t = languageText(useOneLvLanguage());
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements || submitting) return;
    setSubmitting(true);
    setError(null);
    const returnUrl = `${window.location.origin}/order-confirmation?order=${encodeURIComponent(orderNumber)}`;
    const { error: err } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: returnUrl },
    });
    if (err) {
      setError(err.message ?? t("Payment failed", "Échec du paiement", "El pago falló"));
      setSubmitting(false);
    }
    // Otherwise the browser is redirecting to return_url.
  };

  return (
    <form onSubmit={onSubmit} aria-busy={submitting} className="space-y-3">
      <p className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
        <Lock size={12} />{" "}
        {t("Secured by Stripe", "Paiement sécurisé par Stripe", "Pago protegido por Stripe")}
      </p>
      <PaymentElement />
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={!stripe || !elements || submitting}
          className="flex-1 rounded-md bg-electric px-4 py-3 text-sm font-bold text-electric-foreground shadow-glow hover:opacity-90 disabled:opacity-60"
        >
          {submitting
            ? t("Processing…", "Traitement en cours…", "Procesando…")
            : t("Pay now", "Payer maintenant", "Pagar ahora")}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-border px-4 py-3 text-sm font-semibold text-navy hover:bg-muted"
          >
            {t("Back to order", "Retour à la commande", "Volver al pedido")}
          </button>
        )}
      </div>
    </form>
  );
}
