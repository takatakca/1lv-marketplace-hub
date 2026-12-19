import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";
import { createElement } from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "lucide-react";
import * as zod from "zod";
import ts from "typescript";

let language, settings, result, reply;
const deps = {
  "react/jsx-runtime": jsx,
  "lucide-react": icons,
  zod,
  "@tanstack/react-router": {
    createFileRoute: () => (route) => route,
    Link: ({ to, children }) => createElement("a", { href: to }, children),
  },
  "@tanstack/react-query": { useQuery: () => result },
  "@/components/AppLayout": { AppLayout: ({ children }) => children },
  "@/hooks/use-1lv-language": { useOneLvLanguage: () => language },
  "@/hooks/use-marketplace-settings": { usePublicMarketplaceSettings: () => settings },
  "@/lib/promotions.functions": {},
  "@/integrations/supabase/client": {
    supabase: {
      from: (view) => {
        assert.equal(view, "public_promotions");
        return { select: () => ({ order: () => ({ order: () => reply }) }) };
      },
    },
  },
};

function load(file) {
  const { outputText } = ts.transpileModule(
    readFileSync(new URL("../src/" + file, import.meta.url), "utf8"),
    {
      fileName: file,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
      },
    },
  );
  const exports = {};
  compileFunction(outputText, ["exports", "require"], { filename: file })(exports, (name) => {
    assert.ok(Object.hasOwn(deps, name), "Unexpected dependency " + name);
    return deps[name];
  });
  return exports;
}

const locale = (deps["@/lib/marketplace-language"] = load("lib/marketplace-language.ts"));
const api = (deps["@/services/promotions"] = load("services/promotions.ts"));
const Page = load("routes/coupons.tsx").Route.component;
const render = () => renderToStaticMarkup(createElement(Page));
const offer = {
  id: "11111111-1111-4111-8111-111111111111",
  code: "TEST",
  name: "Fixture",
  description: null,
  discount_type: "percent",
  discount_value: 12.5,
  max_discount: 8.5,
  min_order: 21.25,
  starts_at: null,
  ends_at: "2030-01-03T00:00:00+00:00",
  first_order_only: true,
  stackable: false,
  priority: 1,
};
for (reply of [{ error: new Error("offline"), data: [] }, { data: null }, { data: [{}] }]) {
  await assert.rejects(api.listPublicPromotions());
}
reply = { data: [] };
assert.deepEqual(await api.listPublicPromotions(), []);
reply = { data: [offer] };
const data = await api.listPublicPromotions();
assert.deepEqual(data, [offer]);
for (const [code, failure, empty, cap, free, first] of [
  [
    "EN",
    "Promotions could not be loaded.",
    "No public promotion codes",
    "up to",
    "Free shipping",
    "First paid order only",
  ],
  [
    "FR",
    "Impossible de charger",
    "Aucun code promotionnel",
    "jusqu’à",
    "Livraison gratuite",
    "Première commande payée",
  ],
  [
    "ES",
    "No se pudieron cargar",
    "Por ahora no hay códigos",
    "hasta",
    "Envío gratis",
    "Solo en el primer pedido",
  ],
]) {
  language = code;
  settings = { settings: null };
  result = { isPending: true };
  assert.ok(render().includes('role="status"') && !render().includes(empty));
  result = { isError: true };
  assert.ok(
    render().includes(failure) && !render().includes(empty) && render().includes("<button"),
  );
  result = { data: [] };
  assert.ok(render().includes(empty) && !render().includes(locale.formatLocalizedCAD(49, code)));
  settings = { settings: { free_shipping_threshold: 68.75 } };
  result = { data };
  const html = render();
  for (const part of [
    cap,
    first,
    offer.code,
    offer.ends_at,
    ...[68.75, 8.5, 21.25].map((amount) => locale.formatLocalizedCAD(amount, code)),
  ]) {
    assert.ok(html.includes(part), part);
  }
  settings.error = "unavailable";
  assert.ok(!render().includes(locale.formatLocalizedCAD(68.75, code)));
  assert.equal(api.describePromotion({ ...offer, discount_type: "free_shipping" }, code), free);
  assert.ok(
    api
      .describePromotion({ ...offer, discount_type: "fixed" }, code)
      .includes(locale.formatLocalizedCAD(12.5, code)),
  );
}
console.log(
  "Coupons passed EN/FR/ES, localized CAD, error, retry control, missing settings and empty-result checks.",
);
