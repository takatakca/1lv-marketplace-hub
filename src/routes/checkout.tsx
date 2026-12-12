import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Lock, MapPin } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { useCart } from "@/hooks/use-cart";
import { useOneLvLanguage, type OneLvLanguage } from "@/hooks/use-1lv-language";
import { checkoutText, checkoutError, provinceName } from "@/lib/checkout-language";
import {
  CANADIAN_PROVINCES,
  calculateCanadianOrderTotals,
  calculateEstimatedTax,
  type CanadianProvinceCode,
} from "@/lib/canada-commerce";
import { toast } from "sonner";
import { createOrder, type Address } from "@/services/checkout";
import { createPaymentIntent, isStripeConfigured } from "@/services/payments";
import { StripePaymentForm } from "@/components/StripePaymentForm";
import { SavedShippingAddresses } from "@/components/SavedShippingAddresses";
import { useAuth } from "@/hooks/use-auth";
import { usePublicMarketplaceSettings } from "@/hooks/use-marketplace-settings";
import { saveGuestPaymentContext } from "@/services/guest-payment";

export const Route = createFileRoute("/checkout")({
  component: Checkout,
  head: () => ({
    meta: [
      { title: "Secure checkout — 1LV.CA" },
      {
        name: "description",
        content:
          "Secure Canadian checkout in CAD with province-based estimated sales tax and protected payments.",
      },
    ],
  }),
});

function Field({
  label,
  name,
  ...props
}: { label: string; name: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-navy">{label}</span>
      <input
        name={name}
        {...props}
        className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm outline-none transition focus:border-electric focus:ring-2 focus:ring-electric/10"
      />
    </label>
  );
}

function ProvinceField({
  language,
  label,
  value,
  onChange,
}: {
  language: OneLvLanguage;
  label: string;
  value: CanadianProvinceCode;
  onChange: (value: CanadianProvinceCode) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-navy">{label}</span>
      <select
        name="province"
        autoComplete="address-level1"
        required
        value={value}
        onChange={(event) => onChange(event.target.value as CanadianProvinceCode)}
        className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm outline-none transition focus:border-electric focus:ring-2 focus:ring-electric/10"
      >
        {CANADIAN_PROVINCES.map((province) => (
          <option key={province.code} value={province.code}>
            {provinceName(province, language)}
          </option>
        ))}
      </select>
    </label>
  );
}

type PricingSnapshot = {
  subtotal: number;
  shipping: number | null;
  taxes: number;
  discount: number;
  promotionSavings: number;
  promotionCode: string | null;
  total: number | null;
  taxLabel: string;
};

type PaymentStep = {
  orderId: string;
  orderNumber: string;
  clientSecret: string;
  pricing: PricingSnapshot;
};

function Checkout() {
  const { user } = useAuth();
  // A new identity must never inherit the previous customer's form or payment step.
  return (
    <AppLayout>
      <CheckoutSession key={user?.id ?? "guest"} user={user} />
    </AppLayout>
  );
}

function CheckoutSession({ user }: { user: ReturnType<typeof useAuth>["user"] }) {
  const language = useOneLvLanguage();
  const t = checkoutText(language);
  const { items, subtotal, syncStatus, retrySync } = useCart();
  const {
    settings: marketplaceSettings,
    loading: checkingRates,
    retry: retryRates,
  } = usePublicMarketplaceSettings();
  const nav = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [province, setProvince] = useState<CanadianProvinceCode>("QC");
  const [paymentStep, setPaymentStep] = useState<PaymentStep | null>(null);
  const paymentHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (paymentStep) paymentHeading.current?.focus();
  }, [paymentStep]);
  const checkoutKeyRef = useRef<string | null>(null);
  const guestBlocked = !user && marketplaceSettings?.allow_guest_checkout === false;
  const unavailableItems = items.some(
    (item) => item.available === false || (item.maxQty !== undefined && item.qty > item.maxQty),
  );
  const checkoutBlocked = syncStatus !== "ready" || unavailableItems;
  const contactEmail =
    user?.email && !user.email.toLowerCase().endsWith("@auth.1lv.ca") ? user.email : "";

  const preview = useMemo(
    () =>
      marketplaceSettings
        ? calculateCanadianOrderTotals({
            subtotal,
            province,
            shipping: {
              freeShippingThresholdCad: marketplaceSettings.free_shipping_threshold,
              standardShippingFeeCad: marketplaceSettings.standard_shipping_fee,
            },
          })
        : null,
    [subtotal, province, marketplaceSettings],
  );

  const previewPricing: PricingSnapshot = preview
    ? {
        subtotal: preview.subtotal,
        shipping: preview.shippingTotal,
        taxes: preview.taxTotal,
        discount: 0,
        promotionSavings: 0,
        promotionCode: null,
        total: preview.total,
        taxLabel: preview.taxProfile.taxLabel,
      }
    : {
        subtotal,
        shipping: null,
        taxes: calculateEstimatedTax(subtotal, province),
        discount: 0,
        promotionSavings: 0,
        promotionCode: null,
        total: null,
        taxLabel: CANADIAN_PROVINCES.find((entry) => entry.code === province)?.taxLabel ?? t.tax,
      };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || paymentStep) return;
    if (syncStatus !== "ready") {
      toast.error(t.syncFirst);
      return;
    }
    if (unavailableItems || items.length === 0) {
      toast.error(items.length === 0 ? t.empty : t.stockError);
      return;
    }
    if (!marketplaceSettings) {
      toast.error(checkingRates ? t.checkingRates : t.ratesUnavailable);
      return;
    }
    if (guestBlocked) {
      toast.error(t.signInRequired);
      return;
    }

    setSubmitting(true);
    const checkoutForm = event.currentTarget;
    const form = new FormData(checkoutForm);
    const get = (key: string) => String(form.get(key) ?? "").trim();

    const shippingAddress: Address = {
      first_name: get("first_name"),
      last_name: get("last_name"),
      address: get("address"),
      city: get("city"),
      province,
      postal_code: get("postal_code").toUpperCase(),
      country: "Canada",
    };

    try {
      checkoutKeyRef.current ??= crypto.randomUUID();
      const result = await createOrder({
        items,
        email: get("email"),
        phone: get("phone"),
        shipping_address: shippingAddress,
        checkout_key: checkoutKeyRef.current,
        promotion_code: get("promotion_code") || null,
        shipping_settings: marketplaceSettings
          ? {
              freeShippingThresholdCad: marketplaceSettings.free_shipping_threshold,
              standardShippingFeeCad: marketplaceSettings.standard_shipping_fee,
            }
          : undefined,
      });

      if (!result.demo && result.checkout_key && result.guest_payment_token) {
        saveGuestPaymentContext({
          orderId: result.order_id,
          orderNumber: result.order_number,
          checkoutKey: result.checkout_key,
          token: result.guest_payment_token,
          createdAt: new Date().toISOString(),
        });
      }

      // Never start a payment or navigate a different shopper's checkout.
      if (!checkoutForm.isConnected) return;
      const intent = await createPaymentIntent(result.order_id, result.guest_payment_token);

      if (!checkoutForm.isConnected) return;
      if (isStripeConfigured() && intent.clientSecret && !intent.pending && !result.demo) {
        setPaymentStep({
          orderId: result.order_id,
          orderNumber: result.order_number,
          clientSecret: intent.clientSecret,
          pricing: {
            subtotal: result.subtotal,
            shipping: result.shipping_total,
            taxes: result.tax_total,
            discount: result.discount_total,
            promotionSavings: result.promotion_savings_total,
            promotionCode: result.promotion_code,
            total: result.total,
            taxLabel: result.tax_label,
          },
        });
        setSubmitting(false);
        return;
      }

      // An unpaid order is NOT a completed purchase. Keep the cart intact
      // so that a failed or unavailable payment cannot silently lose items.
      toast.message(result.demo ? t.demo : t.pending, {
        description: result.demo ? t.demoNote : t.retryPayment,
      });
      nav({
        to: "/order-confirmation",
        search: {
          order: result.order_number,
          demo: result.demo ? 1 : 0,
        } as never,
      });
    } catch (error) {
      if (!checkoutForm.isConnected) return;
      console.error(error);
      const message = error instanceof Error ? error.message : "";
      if (/checkout session expired/i.test(message)) {
        checkoutKeyRef.current = null;
      }
      toast.error(checkoutError(message, language));
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-electric">
            {t.protected}
          </p>
          <h1 className="font-display text-3xl font-extrabold text-navy">{t.checkout}</h1>
        </div>
        <div className="hidden items-center gap-2 rounded-full border border-success/20 bg-success/5 px-3 py-1.5 text-xs font-semibold text-success sm:flex">
          <Lock size={13} /> CAD · {t.secure}
        </div>
      </div>

      {paymentStep ? (
        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px]">
          <section className="rounded-xl border border-border bg-card p-5 shadow-card">
            <h2 tabIndex={-1} ref={paymentHeading} className="mb-1 font-bold text-navy">
              {t.completePayment}
            </h2>
            <p className="mb-4 text-xs text-muted-foreground">
              {t.order} <span className="font-semibold text-navy">{paymentStep.orderNumber}</span>
            </p>
            <StripePaymentForm
              clientSecret={paymentStep.clientSecret}
              orderNumber={paymentStep.orderNumber}
              onCancel={() => {
                // Leaving the payment form does not pay or cancel the order.
                // Preserve the cart and direct shoppers to the pending order.
                toast.message(t.unpaid, { description: t.retryPayment });
                nav({
                  to: "/order-confirmation",
                  search: {
                    order: paymentStep.orderNumber,
                    demo: 0,
                  } as never,
                });
              }}
            />
          </section>
          <OrderSummary t={t} items={items} pricing={paymentStep.pricing} />
        </div>
      ) : (
        <form
          onSubmit={onSubmit}
          aria-busy={submitting}
          className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px]"
        >
          <div className="space-y-6">
            <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="font-bold text-navy">{t.contact}</h2>
                <span className="text-[11px] font-medium text-muted-foreground">{t.receipt}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label={t.email}
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  defaultValue={contactEmail}
                  placeholder={t.emailExample}
                />
                <Field
                  label={t.phone}
                  name="phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  placeholder="+1 514 555 0123"
                />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {user
                  ? t.linked
                  : !marketplaceSettings
                    ? null
                    : guestBlocked
                      ? t.signInRequired
                      : t.guest}
              </p>
            </section>

            <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <MapPin size={17} className="text-electric" />
                <h2 className="font-bold text-navy">{t.shippingAddress}</h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t.firstName} name="first_name" required autoComplete="given-name" />
                <Field label={t.lastName} name="last_name" required autoComplete="family-name" />
                <div className="sm:col-span-2">
                  <Field label={t.street} name="address" required autoComplete="street-address" />
                </div>
                <Field label={t.city} name="city" required autoComplete="address-level2" />
                <ProvinceField
                  language={language}
                  label={t.province}
                  value={province}
                  onChange={setProvince}
                />
                <div>
                  <Field
                    label={t.postalCode}
                    aria-describedby="postal-example"
                    name="postal_code"
                    required
                    autoComplete="postal-code"
                    pattern="[A-Za-z]\d[A-Za-z][ \-]?\d[A-Za-z]\d"
                    placeholder="H2X 1Y4"
                  />
                  <span id="postal-example" className="text-xs text-muted-foreground">
                    {t.postalHint} · H2X 1Y4
                  </span>
                </div>
                <Field label={t.country} name="country" value={t.canada} readOnly />
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">{t.taxNote}</p>
              {user && (
                <SavedShippingAddresses
                  key={user.id}
                  userId={user.id}
                  onProvinceChange={setProvince}
                  disabled={submitting}
                />
              )}
            </section>

            <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <h2 className="mb-3 font-bold text-navy">{t.promoPayment}</h2>
              <Field
                label={t.promoCode}
                name="promotion_code"
                autoComplete="off"
                maxLength={32}
                placeholder={t.promoPlaceholder}
              />
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                {t.promoNote}
              </p>
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                <Lock size={12} /> {isStripeConfigured() ? t.nextStep : t.pendingOnly}
              </p>
            </section>
          </div>

          <OrderSummary t={t} items={items} pricing={previewPricing}>
            {!marketplaceSettings && items.length > 0 ? (
              <div role="status" className="space-y-2 text-sm">
                <p>{checkingRates ? t.checkingRates : t.ratesUnavailable}</p>
                {!checkingRates && (
                  <button
                    type="button"
                    onClick={() => void retryRates()}
                    className="min-h-11 font-semibold text-electric hover:underline"
                  >
                    {t.retryRates}
                  </button>
                )}
              </div>
            ) : guestBlocked ? (
              <Link
                to="/login"
                className="block w-full rounded-md bg-navy px-4 py-3 text-center text-sm font-bold text-navy-foreground transition hover:bg-electric"
              >
                {t.signIn}
              </Link>
            ) : checkoutBlocked ? (
              <div
                role="status"
                className="space-y-2 rounded-lg border border-border bg-muted/40 p-3 text-sm"
              >
                <p className="font-medium text-navy">
                  {syncStatus === "syncing"
                    ? t.syncing
                    : syncStatus === "error"
                      ? t.syncFailed
                      : t.stockError}
                </p>
                {syncStatus === "error" ? (
                  <button
                    type="button"
                    onClick={retrySync}
                    className="font-semibold text-electric hover:underline"
                  >
                    {t.retrySync}
                  </button>
                ) : (
                  <Link to="/cart" className="font-semibold text-electric hover:underline">
                    {t.review}
                  </Link>
                )}
              </div>
            ) : items.length === 0 ? (
              <div role="status" className="space-y-2 text-sm">
                <p>{t.empty}</p>
                <Link to="/categories" className="font-semibold text-electric hover:underline">
                  {t.startShopping}
                </Link>
              </div>
            ) : (
              <button
                type="submit"
                disabled={submitting || checkoutBlocked || items.length === 0}
                className="w-full rounded-md bg-electric px-4 py-3 text-sm font-bold text-electric-foreground shadow-glow transition hover:opacity-90 disabled:opacity-60"
              >
                {submitting ? t.processing : isStripeConfigured() ? t.continue : t.place}
                {!submitting && preview ? ` · ${t.amount(preview.total)}` : null}
              </button>
            )}
          </OrderSummary>
        </form>
      )}
    </div>
  );
}

function OrderSummary({
  t,
  items,
  pricing,
  children,
}: {
  t: ReturnType<typeof checkoutText>;
  items: ReturnType<typeof useCart>["items"];
  pricing: PricingSnapshot;
  children?: React.ReactNode;
}) {
  return (
    <aside className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-card lg:sticky lg:top-28 lg:self-start">
      <h2 className="font-bold text-navy">{t.summary}</h2>
      <ul
        aria-label={t.summary}
        tabIndex={0}
        className="max-h-72 space-y-2 overflow-y-auto text-sm"
      >
        {items.map((item) => (
          <li key={item.lineId} className="flex gap-3">
            <img src={item.image} alt="" className="h-12 w-12 rounded-md object-cover" />
            <div className="flex-1 text-xs">
              <p className="line-clamp-2 font-medium text-navy">{item.title}</p>
              {item.variant && (
                <p className="text-muted-foreground">
                  {Object.entries(item.variant)
                    .map(([key, value]) => `${key}: ${value}`)
                    .join(" · ")}
                </p>
              )}
              <p className="text-muted-foreground">
                {t.quantity} · {item.qty}
              </p>
            </div>
            <span className="text-sm font-semibold">{t.amount(item.price * item.qty)}</span>
          </li>
        ))}
      </ul>
      <dl className="space-y-1.5 border-y border-border py-3 text-sm">
        <div className="flex justify-between gap-2">
          <dt>{t.subtotal}</dt>
          <dd>{t.amount(pricing.subtotal)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt>{t.shipping}</dt>
          <dd className="text-right">
            {pricing.shipping == null
              ? t.confirmed
              : pricing.shipping === 0
                ? t.free
                : t.amount(pricing.shipping)}
          </dd>
        </div>
        {pricing.promotionSavings > 0 && (
          <div className="flex justify-between gap-2 font-semibold text-success">
            <dt>
              {t.promotion}
              {pricing.promotionCode ? ` (${pricing.promotionCode})` : ""}
            </dt>
            <dd>-{t.amount(pricing.promotionSavings)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <dt>
            {t.estimatedTax} ({pricing.taxLabel})
          </dt>
          <dd>{t.amount(pricing.taxes)}</dd>
        </div>
      </dl>
      <div role="status" className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-bold text-navy">Total</span>
        <span className="text-xl font-extrabold text-navy">
          {pricing.total == null ? t.confirmed : t.amount(pricing.total)}
        </span>
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">{t.currencyNote}</p>
      {children}
    </aside>
  );
}
