import assert from "node:assert/strict";
import { defaultParseSearch } from "@tanstack/react-router";
import { catalogSearchSchema } from "../src/lib/catalog-search-schema.ts";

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
console.log("Search URL parsing and Standard Schema regression checks passed.");
