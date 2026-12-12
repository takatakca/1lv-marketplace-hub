import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";
import { createElement, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as react from "react";
import * as runtime from "react/jsx-runtime";
import * as icons from "lucide-react";
import ts from "typescript";

// Render the production route components with an isolated cart and no network,
// payment SDK, database, browser, credentials or real order creation.
const item = {
  lineId: "a",
  title: "Test",
  slug: "a",
  vendorSlug: "shop",
  qty: 2,
  price: 10,
  image: "/test.png",
};
const settings = {
  free_shipping_threshold: 49,
  standard_shipping_fee: 7.99,
  allow_guest_checkout: true,
};
let language, cart, user, stripe, configured;
let quote = settings;
let checkingRates = false;
const imports = {
  react,
  "react/jsx-runtime": runtime,
  "lucide-react": icons,
  "@tanstack/react-router": {
    createFileRoute: () => (route) => route,
    Link: ({ to, children }) => createElement("a", { href: to }, children),
    useNavigate: () => assert.fail,
  },
  "@/components/AppLayout": { AppLayout: ({ children }) => children },
  "@/components/SavedShippingAddresses": {
    SavedShippingAddresses: ({ userId }) => createElement("span", { "data-address-owner": userId }),
  },
  "@/hooks/use-auth": { useAuth: () => ({ user }) },
  "@/hooks/use-cart": { useCart: () => cart },
  "@/hooks/use-marketplace-settings": {
    usePublicMarketplaceSettings: () => ({
      settings: quote,
      loading: checkingRates,
      retry: assert.fail,
    }),
  },
  "@/hooks/use-1lv-language": { useOneLvLanguage: () => language },
  "@/services/checkout": { createOrder: assert.fail },
  "@/services/guest-payment": { saveGuestPaymentContext: assert.fail },
  "@/services/payments": { isStripeConfigured: () => configured, createPaymentIntent: assert.fail },
  sonner: { toast: { error: assert.fail, message: assert.fail } },
  "@stripe/stripe-js": { loadStripe: assert.fail },
  "@stripe/react-stripe-js": {
    useStripe: () => stripe,
    useElements: () => ({}),
    PaymentElement: () => null,
    Elements: ({ options, children }) =>
      createElement("div", { "data-stripe-locale": options.locale }, children),
  },
};

function load(file, dependencies = imports) {
  const source = readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source.replaceAll("import.meta.env", "({})"), {
    fileName: file,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  compileFunction(outputText, ["exports", "require"], { filename: file })(exports, (name) => {
    assert.ok(Object.hasOwn(dependencies, name), "Unexpected import " + name);
    return dependencies[name];
  });
  return exports;
}

for (const file of [
  "lib/marketplace-language.ts",
  "lib/canada-commerce.ts",
  "lib/checkout-language.ts",
  "components/FreeShippingBar.tsx",
  "components/EmptyState.tsx",
]) {
  imports["@/" + file.replace(/\.tsx?$/, "")] = load(file);
}
const { checkoutText, checkoutError } = imports["@/lib/checkout-language"];
const { calculateCanadianOrderTotals, calculateEstimatedTax } = imports["@/lib/canada-commerce"];
// Match the Québec order in supabase/tests/database/checkout_integrity_test.sql.
const qc = calculateCanadianOrderTotals({ subtotal: 20, province: "QC" });
assert.equal(qc.shippingTotal, 7.99);
assert.equal(qc.taxTotal, 4.19);
assert.equal(qc.total, 32.18);
const free = calculateCanadianOrderTotals({ subtotal: 49, discountTotal: 9, province: "BC" });
assert.equal(free.shippingTotal, 0);
assert.equal(free.taxTotal, 4.8);
assert.equal(free.total, 44.8);
assert.equal(calculateEstimatedTax(10.5, "ON"), 1.37); // round half a cent up
assert.equal(calculateEstimatedTax(0, "NS"), 0);
const payment = load("components/StripePaymentForm.tsx", {
  ...imports,
  // SSR does not run the loading effect. Supply each Stripe SDK readiness state.
  react: { ...react, useState: (initial = stripe) => useState(initial) },
});
imports["@/components/StripePaymentForm"] = payment;
const Cart = load("routes/cart.tsx").Route.component;
const Checkout = load("routes/checkout.tsx").Route.component;
const Shipping = load("routes/shipping.tsx", {
  ...imports,
  "@/components/ContentPage": { ContentPage: ({ children }) => children },
}).Route.component;

// Test the real server-side mapper without invoking any hosted RPCs.
let rpcResult;
const readSettings = load("lib/public-marketplace-settings.functions.ts", {
  "@tanstack/react-start": { createServerFn: () => ({ handler: (handler) => handler }) },
  "@/integrations/supabase/client.server": {
    supabaseAdmin: {
      rpc: async (name) => {
        assert.equal(name, "get_public_marketplace_settings");
        return rpcResult;
      },
    },
  },
}).getPublicMarketplaceSettings;
for (rpcResult of [
  { data: [] },
  { data: null },
  { data: [settings, settings] },
  { data: [settings], error: { message: "internal" } },
]) {
  await assert.rejects(readSettings(), /settings unavailable/);
}
for (const value of [null, "", " ", "unknown", false, -1, NaN, "1.234", Infinity]) {
  for (const field of ["free_shipping_threshold", "standard_shipping_fee"]) {
    rpcResult = { data: [{ ...settings, [field]: value }] };
    await assert.rejects(readSettings(), /settings unavailable/);
  }
}
rpcResult = { data: [{ ...settings, allow_guest_checkout: undefined }] };
await assert.rejects(readSettings(), /settings unavailable/);
rpcResult = {
  data: [
    {
      ...settings,
      free_shipping_threshold: "0.00",
      standard_shipping_fee: 0,
      allow_guest_checkout: false,
    },
  ],
};
const zero = await readSettings();
assert.equal(zero.free_shipping_threshold, 0);
assert.equal(zero.standard_shipping_fee, 0);
assert.equal(zero.allow_guest_checkout, false);
const render = (component, props) => renderToStaticMarkup(createElement(component, props));

for (const [code, title, proceed, country, region, pay, locale] of [
  ["EN", "Your cart", "Continue to payment", "Canada", "British Columbia", "Pay now", "en-CA"],
  [
    "FR",
    "Votre panier",
    "Passer au paiement",
    "Canada",
    "Colombie-Britannique",
    "Payer maintenant",
    "fr-CA",
  ],
  [
    "ES",
    "Tu carrito",
    "Continuar al pago",
    "Canadá",
    "Columbia Británica",
    "Pagar ahora",
    "es-419",
  ],
]) {
  language = code;
  user = null;
  configured = true;
  const t = checkoutText(language);
  cart = { items: [item], subtotal: 20, count: 2, syncStatus: "ready" };
  const basket = render(Cart);
  assert.ok(basket.includes(title) && basket.includes(t.proceed));
  assert.ok(basket.includes(t.quantityFor(item.title)) && basket.includes(t.remove(item.title)));
  assert.ok(basket.includes(t.amount(29))); // free shipping threshold less subtotal
  const shipping = render(Shipping);
  assert.ok(shipping.includes(t.amount(49)) && shipping.includes(t.amount(7.99)));
  quote = null;
  for (checkingRates of [true, false]) {
    const view = render(Checkout);
    assert.doesNotMatch(view, /type="submit"/);
    assert.ok(view.includes(checkingRates ? t.checkingRates : t.retryRates));
    assert.ok(!view.includes(t.guest));
    const info = render(Shipping);
    assert.ok(info.includes(checkingRates ? t.checkingRates : t.retryRates));
    assert.ok(!info.includes(t.amount(49)) && !info.includes(t.amount(7.99)));
  }
  quote = settings;
  const guest = render(Checkout);
  assert.ok(guest.includes(t.guest) && guest.includes(proceed));
  assert.ok(guest.includes(t.amount(32.18)));
  assert.ok(guest.includes(country) && guest.includes(region));
  assert.equal(guest.match(/<option /g)?.length, 13);
  assert.doesNotMatch(guest, /data-address-owner/);
  assert.match(guest, /aria-describedby="postal-example"/);
  const postal = new RegExp("^" + guest.match(/pattern="([^"]+)"/)[1] + "$", "v");
  for (const value of ["H2X 1Y4", "h2x1y4", "H2X-1Y4"]) assert.ok(postal.test(value));
  assert.equal(postal.test("12345"), false);
  assert.ok(checkoutError("Shipping postal code is invalid.", code).includes("H2X 1Y4"));
  assert.ok(!checkoutError("internal diagnostic", code).includes("internal diagnostic"));

  configured = false;
  assert.ok(render(Checkout).includes(t.pendingOnly) && render(Checkout).includes(t.place));
  settings.allow_guest_checkout = false;
  assert.ok(render(Checkout).includes(t.signIn));
  assert.doesNotMatch(render(Checkout), /type="submit"/);
  user = { id: "owner", email: "synthetic@auth.1lv.ca" };
  const signedIn = render(Checkout);
  assert.match(signedIn, /data-address-owner="owner"/);
  assert.doesNotMatch(signedIn, /@auth\.1lv\.ca/);
  assert.ok(signedIn.includes(t.linked));
  settings.allow_guest_checkout = true;
  user = null;

  cart.items = [{ ...item, variant: { Size: "XL" } }];
  assert.ok(render(Cart).includes(t.remove("Test · Size: XL")));
  for (const unavailable of [
    { ...item, maxQty: 0 },
    { ...item, maxQty: 1 },
    { ...item, available: false },
  ]) {
    cart.items = [unavailable];
    assert.ok(render(Cart).includes(t.updateItems));
    assert.match(render(Cart), /aria-describedby="stock-a"/);
    assert.ok(render(Checkout).includes(t.stockError));
    assert.doesNotMatch(render(Checkout), /type="submit"/);
  }
  cart = { items: [], subtotal: 0, count: 0, syncStatus: "syncing" };
  assert.ok(render(Cart).includes(t.syncing) && !render(Cart).includes(t.empty));
  cart.syncStatus = "error";
  assert.ok(render(Cart).includes(t.retrySync) && render(Checkout).includes(t.retrySync));
  cart.syncStatus = "ready";
  assert.ok(render(Cart).includes(t.empty) && render(Checkout).includes(t.startShopping));
  assert.doesNotMatch(render(Checkout), /type="submit"/);

  const payForm = () =>
    render(payment.StripePaymentForm, {
      orderNumber: "test",
      clientSecret: "placeholder",
      onCancel: assert.fail,
    });
  stripe = undefined;
  assert.match(payForm(), /role="status"/);
  stripe = null;
  assert.match(payForm(), /role="alert"/);
  stripe = { confirmPayment: assert.fail };
  assert.ok(payForm().includes('data-stripe-locale="' + locale + '"') && payForm().includes(pay));
}
console.log(
  "PASS: EN/FR/ES cart, checkout, tax and delivery estimates, address visibility, stock, guest restrictions, postal input and mocked Stripe UI",
);
