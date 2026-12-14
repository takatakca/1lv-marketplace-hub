import assert from "node:assert/strict";
import { defaultParseSearch, defaultStringifySearch } from "@tanstack/react-router";
import { catalogSearchSchema, normalizeSearchMaximum } from "../src/lib/catalog-search-schema.ts";
import { intentToSearchParams, parseSearchIntent } from "../src/lib/search-intent.ts";

const validate = (query) => catalogSearchSchema["~standard"].validate(defaultParseSearch(query));
const defaults = {
  q: "", category: "", freeShipping: false, canadian: false,
  rating: 0, sale: false, sort: "relevance",
};

assert.deepEqual((await validate("")).value, defaults);
assert.deepEqual((await validate("?q=coffee&category=kitchen&minPrice=0&maxPrice=50&freeShipping=true&canadian=true&rating=4&sale=false&sort=price-asc")).value, {
  q: "coffee", category: "kitchen", minPrice: 0, maxPrice: 50,
  freeShipping: true, canadian: true, rating: 4, sale: false, sort: "price-asc",
});
assert.deepEqual((await validate("?q=123&category=%5B%22kitchen%22%5D&freeShipping=no&canadian=1&rating=bad&sale=%5Btrue%5D&sort=false")).value, defaults);
assert.deepEqual((await validate("?minPrice=0&maxPrice=0&freeShipping=false&sale=false&unknown=ignored")).value, {
  ...defaults, minPrice: 0, maxPrice: 0,
});
for (const query of ["?minPrice=cheap", "?maxPrice=%5B25%5D", "?raw=17", "?minPrice=null"]) {
  assert.ok((await validate(query)).issues?.length, `Reject invalid strict optional field: ${query}`);
}
for (const value of [Infinity, -Infinity, NaN]) {
  assert.ok((await catalogSearchSchema["~standard"].validate({ minPrice: value })).issues?.length);
}
assert.equal((await validate("?raw=coffee%20under%2050")).value.raw, "coffee under 50");

// Exercise the search box path, including the intent parser before URL validation.
const terms = [
  ["café moulu", { q: "café moulu" }],
  ["CAFE\u0301 MOULU", { q: "café moulu" }],
  ["crème brûlée", { q: "crème brûlée" }],
  ["piñata azul", { q: "piñata azul" }],
  ["thé à la menthe", { q: "thé à la menthe" }],
  ["a cat toy", { q: "cat toy", category: "toys" }],
  ["téléphone", { q: "téléphone" }],
  ["catalogue catégorie", { q: "catalogue catégorie" }],
  ["café moulu under $25", { q: "café moulu", maxPrice: 25 }],
  ["piñata azul $20-$50", { q: "piñata azul", minPrice: 20, maxPrice: 50 }],
  ["winter boots", { q: "winter boots" }],
  ["wireless headphones under $50", { q: "wireless headphones", category: "electronics", maxPrice: 50 }],
  ["phone cover 15", { q: "phone cover 15", category: "electronics" }],
  ["café sous 0 $", { q: "café", maxPrice: 0 }],
  ["café moins de 9,99 $", { q: "café", maxPrice: 9.99 }],
  ["café jusqu’à 5 $", { q: "café", maxPrice: 5 }],
  ["piñata hasta $5", { q: "piñata", maxPrice: 5 }],
  ["piñata menos de 9,99 $", { q: "piñata", maxPrice: 9.99 }],
  ["café entre 5 et 9,99 $", { q: "café", minPrice: 5, maxPrice: 9.99 }],
  ["under $0", { maxPrice: 0 }],
];
for (const [raw, expected] of terms) {
  const params = intentToSearchParams(parseSearchIntent(raw));
  const result = await validate(defaultStringifySearch({ ...params, raw }));
  assert.deepEqual(result.value, { ...defaults, ...expected, raw }, raw);
}
console.log(`Search box to URL: ${terms.length}/${terms.length} passed`);
console.log("Search URL parsing and Standard Schema regression checks passed.");

for (const price of [0, 5, 9.99, 10, 2000]) {
  assert.equal(normalizeSearchMaximum(price, 2000), price, "exact result and saved-search limit");
}
assert.equal(normalizeSearchMaximum(undefined, 2000), 2000);
assert.equal(normalizeSearchMaximum(-1, 2000), 0);
console.log("PASS: exact low and zero search price limits");
