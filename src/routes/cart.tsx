import { createFileRoute, Link } from "@tanstack/react-router";
import { Trash2, ShoppingBag, ShieldCheck, Lock, PackageCheck, Ticket } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { EmptyState } from "@/components/EmptyState";
import { FreeShippingBar } from "@/components/FreeShippingBar";
import { useCart } from "@/hooks/use-cart";
import { usePublicMarketplaceSettings } from "@/hooks/use-marketplace-settings";
import { useOneLvLanguage } from "@/hooks/use-1lv-language";
import { checkoutText } from "@/lib/checkout-language";
import { calculateShipping } from "@/lib/canada-commerce";

export const Route = createFileRoute("/cart")({
  component: CartPage,
  head: () => ({ meta: [{ title: "Your cart — 1LV.CA" }] }),
});

function CartPage() {
  const t = checkoutText(useOneLvLanguage());
  const { items, remove, setQty, subtotal, count, syncStatus, retrySync } = useCart();
  const checkoutBlocked =
    syncStatus !== "ready" ||
    items.some(
      (item) => item.available === false || (item.maxQty !== undefined && item.qty > item.maxQty),
    );
  const { settings: marketplaceSettings } = usePublicMarketplaceSettings();
  const shipping = marketplaceSettings
    ? calculateShipping(subtotal, {
        freeShippingThresholdCad: marketplaceSettings.free_shipping_threshold,
        standardShippingFeeCad: marketplaceSettings.standard_shipping_fee,
      })
    : null;
  const beforeTaxTotal = shipping == null ? subtotal : +(subtotal + shipping).toFixed(2);

  const byVendor = items.reduce<Record<string, typeof items>>((acc, item) => {
    (acc[item.vendorSlug] ??= []).push(item);
    return acc;
  }, {});

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl px-4 py-8">
        <h1 className="font-display text-3xl font-extrabold text-navy">{t.cart}</h1>
        <p role="status" className="mt-1 text-sm text-muted-foreground">
          {syncStatus === "ready" || items.length > 0 ? t.itemCount(count) : null}
        </p>

        {syncStatus === "syncing" && (
          <p
            role="status"
            className="mt-4 rounded-lg border border-border bg-muted p-3 text-sm text-muted-foreground"
          >
            {t.syncing}
          </p>
        )}
        {syncStatus === "error" && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm"
          >
            <span>{t.syncError}</span>
            <button
              type="button"
              onClick={retrySync}
              className="rounded-md bg-navy px-3 py-2 font-semibold text-white"
            >
              {t.retrySync}
            </button>
          </div>
        )}

        {items.length === 0 ? (
          syncStatus === "ready" && (
            <div className="mt-8">
              <EmptyState
                icon={ShoppingBag}
                title={t.empty}
                description={t.browse}
                actionLabel={t.startShopping}
                to="/categories"
              />
            </div>
          )
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="space-y-4">
              {marketplaceSettings ? (
                <FreeShippingBar
                  subtotal={subtotal}
                  threshold={marketplaceSettings.free_shipping_threshold}
                />
              ) : null}

              {Object.entries(byVendor).map(([vendorSlug, group]) => (
                <div
                  key={vendorSlug}
                  className="overflow-hidden rounded-xl border border-border bg-card"
                >
                  <div className="flex items-center justify-between border-b border-border px-4 py-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      {t.soldBy}
                    </span>
                    <Link
                      to="/store/$slug"
                      params={{ slug: vendorSlug }}
                      className="text-sm font-semibold capitalize text-electric hover:underline"
                    >
                      {vendorSlug.replace(/-/g, " ")}
                    </Link>
                  </div>

                  <ul className="divide-y divide-border">
                    {group.map((item) => {
                      const variant = Object.entries(item.variant ?? {})
                        .map(([key, value]) => `${key}: ${value}`)
                        .join(" · ");
                      const label = variant ? `${item.title} · ${variant}` : item.title;
                      const unavailable = item.available === false || item.maxQty === 0;
                      const warning = unavailable
                        ? t.unavailable
                        : item.maxQty !== undefined && item.qty > item.maxQty
                          ? t.stock(item.maxQty)
                          : null;
                      return (
                        <li key={item.lineId} className="flex gap-4 p-4">
                          <Link to="/product/$slug" params={{ slug: item.slug }}>
                            <img
                              src={item.image}
                              alt={item.title}
                              className="h-24 w-24 rounded-lg bg-muted object-cover"
                              loading="lazy"
                            />
                          </Link>

                          <div className="flex min-w-0 flex-1 flex-col">
                            <Link
                              to="/product/$slug"
                              params={{ slug: item.slug }}
                              className="line-clamp-2 font-semibold text-navy hover:text-electric"
                            >
                              {item.title}
                            </Link>

                            {warning && (
                              <p
                                role="status"
                                id={`stock-${item.lineId}`}
                                className="mt-1 text-xs font-semibold text-destructive"
                              >
                                {warning}
                              </p>
                            )}
                            {variant && (
                              <p className="mt-0.5 text-xs text-muted-foreground">{variant}</p>
                            )}

                            <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-3">
                              <div className="flex items-center gap-2">
                                <label className="sr-only" htmlFor={`qty-${item.lineId}`}>
                                  {t.quantityFor(label)}
                                </label>
                                <input
                                  id={`qty-${item.lineId}`}
                                  type="number"
                                  min={1}
                                  disabled={unavailable}
                                  max={unavailable ? undefined : Math.min(item.maxQty ?? 99, 99)}
                                  aria-invalid={warning ? true : undefined}
                                  aria-describedby={warning ? `stock-${item.lineId}` : undefined}
                                  value={item.qty}
                                  onChange={(event) =>
                                    setQty(item.lineId, Number(event.target.value) || 1)
                                  }
                                  className="w-16 rounded-md border border-border px-2 py-1 text-sm"
                                />
                                <button
                                  type="button"
                                  onClick={() => remove(item.lineId)}
                                  className="rounded-md p-2 text-muted-foreground transition hover:bg-destructive/5 hover:text-destructive"
                                  aria-label={t.remove(label)}
                                  aria-describedby={warning ? `stock-${item.lineId}` : undefined}
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                              <span className="text-base font-bold text-navy">
                                {t.amount(item.price * item.qty)}
                              </span>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>

            <aside className="space-y-3 rounded-xl border border-border bg-card p-5 shadow-card lg:sticky lg:top-28 lg:self-start">
              <h2 className="font-bold text-navy">{t.summary}</h2>

              <div className="flex items-start gap-2 rounded-lg border border-electric/15 bg-electric/5 p-3 text-xs text-navy">
                <Ticket size={15} className="mt-0.5 shrink-0 text-electric" />
                <div>
                  <p className="font-semibold">{t.promotions}</p>
                  <p className="mt-0.5 text-muted-foreground">{t.validPromotions}</p>
                </div>
              </div>

              <dl className="space-y-1.5 border-y border-border py-3 text-sm">
                <div className="flex justify-between gap-3">
                  <dt>{t.subtotal}</dt>
                  <dd className="text-right font-medium">{t.amount(subtotal)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>{t.canadaShipping}</dt>
                  <dd className="text-right font-medium">
                    {shipping == null ? t.confirmed : shipping === 0 ? t.free : t.amount(shipping)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 text-muted-foreground">
                  <dt>{t.tax}</dt>
                  <dd className="text-right">{t.taxByProvince}</dd>
                </div>
              </dl>

              <div role="status" className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-bold text-navy">
                  {shipping == null ? t.subtotal : t.beforeTax}
                </span>
                <span className="text-xl font-extrabold text-navy">{t.amount(beforeTaxTotal)}</span>
              </div>

              {checkoutBlocked ? (
                <button
                  type="button"
                  disabled
                  className="block w-full cursor-not-allowed rounded-md bg-muted px-4 py-3 text-sm font-bold text-muted-foreground"
                >
                  {syncStatus !== "ready" ? t.syncFirst : t.updateItems}
                </button>
              ) : (
                <Link
                  to="/checkout"
                  className="block w-full rounded-md bg-electric px-4 py-3 text-center text-sm font-bold text-electric-foreground shadow-glow transition hover:opacity-90"
                >
                  {t.proceed}
                </Link>
              )}

              <div className="grid grid-cols-3 gap-2 pt-2 text-[10px] text-muted-foreground">
                <div className="flex flex-col items-center gap-0.5 text-center">
                  <ShieldCheck size={14} className="text-success" /> {t.protection}
                </div>
                <div className="flex flex-col items-center gap-0.5 text-center">
                  <Lock size={14} className="text-electric" /> {t.verifiedTotal}
                </div>
                <div className="flex flex-col items-center gap-0.5 text-center">
                  <PackageCheck size={14} className="text-electric" /> {t.returns}
                </div>
              </div>

              <p className="text-center text-[11px] text-muted-foreground">{t.secure} · CAD</p>
            </aside>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
