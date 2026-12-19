import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";
import * as react from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "lucide-react";
import * as zod from "zod";
import ts from "typescript";

// No browser, database or payment service. Exercise the actual UI and the
// response validator with a synthetic signed-in account and a fake RPC.
const userId = "11111111-1111-4111-8111-111111111111";
const id = "22222222-2222-4222-8222-222222222222";
const address = {
  first_name: "Test", last_name: "Address", address: "12 Test St", city: "Montréal",
  province: "QC", postal_code: "H2X 1Y4", country: "Canada",
};
const sample = [{ id, shipping_address: address }];
const calls = [];
let response, language, user, rows;
const deps = {
  react,
  "react/jsx-runtime": jsx,
  "lucide-react": icons,
  zod,
  "@/hooks/use-auth": { useAuth: () => ({user, roles: [], loading: false}) },
  "@/hooks/use-1lv-language": { useOneLvLanguage: () => language },
  "@/integrations/supabase/client": {
    supabase: { rpc: async (...args) => { calls.push(args); return response; } },
  },
  "@/components/AppLayout": { AppLayout: ({children}) => children },
  "@tanstack/react-router": {
    createFileRoute: () => (route) => route,
    Link: ({to, children}) => react.createElement("a", {href: to}, children),
  },
};

function load(file, imports = deps) {
  const source = readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
  const {outputText} = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  compileFunction(outputText, ["exports", "require"], { filename: file })(exports, (name) => {
    assert.ok(Object.hasOwn(imports, name), "Unexpected dependency " + name);
    return imports[name];
  });
  return exports;
}

for (const name of ["lib/marketplace-language", "lib/canada-commerce", "lib/checkout-language", "services/shipping-addresses"]) {
  deps["@/" + name] = load(name + ".ts");
}
const api = deps["@/services/shipping-addresses"];
response = {data: sample, error: null};
assert.deepEqual(await api.listShippingAddresses(userId), sample);
response = {data: id, error: null};
assert.equal(await api.saveShippingAddress(userId, address), id);
response = {data: true, error: null};
await api.removeShippingAddress(userId, id);
assert.deepEqual(calls, [
  ["list_my_shipping_addresses", {_expected_user_id: userId}],
  ["save_my_shipping_address", {_expected_user_id: userId, _address: address}],
  ["delete_my_shipping_address", {_expected_user_id: userId, _address_id: id}],
]);
response = {data: false, error: null};
await assert.rejects(api.removeShippingAddress(userId, id));
for (const data of [null, [{}], [{id, shipping_address: {...address, province: "XX"}}]]) {
  response = {data, error: null};
  await assert.rejects(api.listShippingAddresses(userId));
}
response = {data: sample, error: new Error("revoked")};
await assert.rejects(api.listShippingAddresses(userId), /revoked/);

// SSR has no effects. Provide the address list as the initial state so we
// can verify account/checkout markup and the guest boundary for all locales.
let initial;
const widget = load("components/SavedShippingAddresses.tsx", {
  ...deps,
  react: {...react, useState: (value) => react.useState(initial++ === 0 ? rows : value)},
});
deps["@/components/SavedShippingAddresses"] = widget;
const Account = load("routes/account.tsx").Route.component;
function render(component, props) {
  initial = 0;
  return renderToStaticMarkup(react.createElement(component, props));
}
for (const [locale, heading, use, save, remove] of [
  ["EN", "Saved shipping addresses", "Use this address", "Save this address to my account", "Remove"],
  ["FR", "Adresses de livraison enregistrées", "Utiliser cette adresse", "Enregistrer cette adresse dans mon compte", "Retirer"],
  ["ES", "Direcciones de envío guardadas", "Usar esta dirección", "Guardar esta dirección en mi cuenta", "Eliminar"],
]) {
  language = locale;
  rows = sample;
  user = null;
  const guest = render(Account);
  assert.ok(!guest.includes(heading) && !guest.includes(address.address));
  user = {id: userId, email: "takatak." + userId + "@auth.1lv.ca"};
  const account = render(Account);
  for (const part of [heading, address.address, save, remove]) assert.ok(account.includes(part));
  assert.ok(!account.includes(user.email) && !account.includes(use));
  const checkout = render(widget.SavedShippingAddresses, {userId, onProvinceChange: assert.fail});
  assert.ok(checkout.includes(use) && checkout.includes(save) && checkout.includes(address.address));
  assert.ok(!checkout.includes("<form") && !checkout.includes('type="submit"'));
  rows = [];
  const empty = render(widget.SavedShippingAddresses, {userId, onProvinceChange: assert.fail});
  assert.ok(!empty.includes(address.address) && !empty.includes(use) && empty.includes(save));
}
console.log("Shipping addresses passed RPC confirmation, guest isolation and EN/FR/ES account and checkout rendering.");
