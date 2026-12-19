import assert from "node:assert/strict";
import {
  preferenceEnabled,
  readHistory,
  rememberHistory,
  setPreference,
  showSignupInvitation,
  subscribePrivacy,
} from "../src/lib/privacy-preferences.ts";

assert.equal(showSignupInvitation("/", false, false), false, "no server-side invitation");
assert.equal(preferenceEnabled("history"), false);
assert.deepEqual(readHistory("products"), []);

const products = "1lvca:recent:v1";
const searches = "1lvca:recent-searches:v1";
const essential = new Map([
  ["1lvca:lang", "FR"],
  ["1lvca:cart:v1", "preserve"],
  ["1lvca:guest-merge:v1", "preserve"],
  ["sb-test-auth-token", "preserve"],
  ["1lv_guest_payment:order", "preserve"],
]);
const values = new Map([...essential, [products, '["p1"]'], [searches, '["prior"]']]);
const reads = [];
const writes = [];
const tab = new EventTarget();
tab.localStorage = {
  getItem(key) {
    reads.push(key);
    return values.get(key) ?? null;
  },
  setItem(key, value) {
    writes.push(key);
    values.set(key, value);
  },
  removeItem(key) {
    values.delete(key);
  },
};
globalThis.window = tab;

assert.equal(showSignupInvitation("/", false, false), true);
for (const route of ["/account", "/checkout", "/signup", "/privacy", "/cart", "/product/item"]) {
  assert.equal(showSignupInvitation(route, false, false), false);
}
assert.equal(showSignupInvitation("/", true, false), false);
assert.equal(showSignupInvitation("/", false, true), false);
assert.deepEqual(readHistory("searches"), []);
assert.deepEqual(rememberHistory("products", "p2"), []);
assert.deepEqual(rememberHistory("searches", "new"), []);
assert(
  !reads.includes(products) && !reads.includes(searches),
  "never read histories before opt-in",
);
assert.deepEqual(writes, [], "browsing without a choice must not write anything");

let changes = 0;
const unsubscribe = subscribePrivacy(() => changes++);
assert(setPreference("invitation", false));
assert.equal(showSignupInvitation("/", false, false), false);
assert(setPreference("history", false));
assert(!values.has(products) && !values.has(searches));
assert.equal(changes, 2);
assert(setPreference("history", true));
assert.equal(showSignupInvitation("/", false, false), false);
assert.deepEqual(rememberHistory("searches", " Coffee "), ["Coffee"]);
assert.deepEqual(rememberHistory("searches", "COFFEE"), ["COFFEE"]);
for (let i = 0; i < 14; i++) {
  rememberHistory("products", "product-" + i);
  rememberHistory("searches", "term-" + i);
}
assert.equal(readHistory("products").length, 12);
assert.equal(readHistory("searches").length, 8);
values.set(products, "broken");
assert.deepEqual(readHistory("products"), []);
assert(setPreference("history", false));
assert.deepEqual(rememberHistory("products", "new"), []);
assert(!values.has(products) && !values.has(searches));
assert(setPreference("invitation", true));
assert.equal(showSignupInvitation("/", false, false), true);

const before = changes;
tab.dispatchEvent(Object.assign(new Event("storage"), { key: "1lvca:allow-history:v1" }));
assert.equal(changes, before + 1);
unsubscribe();
assert(setPreference("history", true));
assert.equal(changes, before + 1);
tab.localStorage.setItem = () => {
  throw new Error("quota");
};
assert.equal(setPreference("history", false), false);
assert(!values.has("1lvca:allow-history:v1"), "drop stale permission if quota blocks refusal");
assert.equal(preferenceEnabled("history"), false, "failed refusal remains effective in this tab");
assert.equal(setPreference("invitation", false), false);
assert.equal(showSignupInvitation("/", false, false), false);
for (const [key, value] of essential) assert.equal(values.get(key), value);
Object.defineProperty(tab, "localStorage", {
  get() {
    throw new Error("storage denied");
  },
});
assert.deepEqual(readHistory("products"), []);
assert.equal(setPreference("history", true), false);
assert.equal(preferenceEnabled("history"), false);
delete globalThis.window;
console.log(
  "PASS privacy preferences: guest-only invitation, no pre-consent history reads or writes, withdrawal, limits, blocked storage, cross-tab events, unrelated data preserved",
);
