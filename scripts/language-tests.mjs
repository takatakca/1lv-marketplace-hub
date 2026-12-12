import assert from "node:assert/strict";
import { createElement } from "react";
import { getPaymentPresentation } from "../src/lib/payment-status.ts";
import { renderToStaticMarkup } from "react-dom/server";
import {
  categoryName,
  chipLabel,
  formatLocalizedCAD,
  languageText,
  localeFor,
  resolveLanguage,
} from "../src/lib/marketplace-language.ts";
import {
  readOneLvLanguage,
  setOneLvLanguage,
  useOneLvLanguage,
} from "../src/hooks/use-1lv-language.ts";

assert.equal(resolveLanguage(null, ["de-CH", "fr-CA", "en"]), "FR");
assert.equal(resolveLanguage(null, ["es_MX", "fr"]), "ES");
assert.equal(resolveLanguage("FR", ["es-ES"]), "FR");
assert.equal(resolveLanguage("invalid", ["en-US", "es"]), "EN");
assert.equal(resolveLanguage(null, ["uk", "pt"]), "EN");
assert.equal(resolveLanguage(null, []), "EN");

for (const [code, locale] of [
  ["EN", "en-CA"],
  ["FR", "fr-CA"],
  ["ES", "es-MX"],
]) {
  assert.equal(languageText(code)("EN", "FR", "ES"), code);
  assert.equal(localeFor(code), locale);
  assert.match(formatLocalizedCAD(25.5, code), /CAD/);
}
assert.match(formatLocalizedCAD(25.5, "FR"), /25,50/);
assert.equal(categoryName({ name_en: "Fashion", name_fr: "Vêtements" }, "FR"), "Vêtements");
assert.equal(categoryName({ name_en: "Fashion" }, "ES"), "Moda");
assert.equal(categoryName({ name_en: "Custom" }, "ES"), "Custom");
assert.equal(chipLabel("Top rated", "FR"), "Mieux notés");
assert.equal(chipLabel("On sale", "ES"), "En oferta");

assert.equal(readOneLvLanguage(), "EN");
const storage = new Map();
const browser = new EventTarget();
browser.navigator = { languages: ["pt-BR", "es-PE"], language: "en-CA" };
browser.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};
globalThis.window = browser;
try {
  const choices = [];
  browser.addEventListener("1lvca:language-change", () => choices.push(readOneLvLanguage()));
  assert.equal(readOneLvLanguage(), "ES");
  setOneLvLanguage("FR");
  assert.equal(storage.get("1lvca:lang"), "FR");
  browser.navigator.languages = ["en-CA"];
  assert.equal(readOneLvLanguage(), "FR");
  // Server markup stays deterministic before hydration, even if a browser shim exists.
  function LocaleProbe() {
    return createElement("span", null, useOneLvLanguage());
  }
  assert.equal(renderToStaticMarkup(createElement(LocaleProbe)), "<span>EN</span>");
  storage.set("1lvca:lang", "ES");
  assert.equal(readOneLvLanguage(), "ES");
  Object.defineProperty(browser, "localStorage", {
    get() {
      throw new Error("Storage unavailable");
    },
  });
  assert.equal(readOneLvLanguage(), "EN");
  setOneLvLanguage("ES");
  assert.equal(readOneLvLanguage(), "ES");
  assert.deepEqual(choices, ["FR", "ES"]);
} finally {
  delete globalThis.window;
}
console.log("Language selection, persistence, fallback, SSR and localized labels passed.");

const paymentCases = [
  { demo: true, paymentStatus: "paid" },
  { loading: true, paymentStatus: "paid" },
  { orderFound: false, paymentStatus: "paid" },
  { paymentStatus: "paid" },
  { paymentStatus: "pending" },
  { paymentStatus: "unpaid" },
  { paymentStatus: "failed" },
  { paymentStatus: "processing" },
  { paymentStatus: "partially_refunded" },
  { paymentStatus: "refunded" },
  { paymentStatus: "cancelled" },
  { paymentStatus: "expired" },
  { paymentStatus: "failed", orderStatus: "cancelled" },
  { paymentStatus: "unpaid", orderStatus: "refunded" },
  { paymentStatus: "pending", orderStatus: "expired" },
  { paymentStatus: null },
];

for (const paymentCase of paymentCases) {
  const input = { demo: false, loading: false, orderFound: true, ...paymentCase };
  const { heading, description, ...expected } = getPaymentPresentation(input);
  for (const language of ["FR", "ES"]) {
    const {
      heading: title,
      description: text,
      ...flags
    } = getPaymentPresentation({ ...input, language });
    assert.ok(title && title !== heading);
    assert.ok(text && text !== description);
    assert.deepEqual(flags, expected);
  }
  if (paymentCase.orderStatus) {
    assert.equal(expected.canRetry, false);
    assert.equal(expected.shouldPoll, false);
    assert.equal(expected.verifiedPaid, false);
  } else if (paymentCase.paymentStatus === "unpaid") {
    assert.equal(expected.canRetry, true);
    assert.equal(expected.shouldPoll, true);
    assert.equal(expected.verifiedPaid, false);
  }
}
console.log(
  `Localized payment copy and behavior passed for ${paymentCases.length} states in EN, FR and ES.`,
);
