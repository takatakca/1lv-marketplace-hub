import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
const modelSource = readFileSync(new URL("../src/lib/cart-model.ts", import.meta.url), "utf8");
const jsModel = ts.transpileModule(modelSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const modelUrl = "data:text/javascript;base64," + Buffer.from(jsModel).toString("base64");
const helperSource = readFileSync(
  new URL("../src/lib/cart-merge-intent.ts", import.meta.url),
  "utf8",
).replace('from "@/lib/cart-model"', `from "${modelUrl}"`);
const js = ts.transpileModule(helperSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const m = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
const user = "88888888-8888-4888-8888-888888888888",
  key = "99999999-9999-4999-8999-999999999999";
const product = "77777777-7777-4777-8777-777777777777";
const item = {
  lineId: product,
  productId: product,
  slug: "hat",
  title: "Hat",
  vendorSlug: "shop",
  image: "",
  price: 40,
  qty: 2,
};
const original = m.makeGuestMergeAttempt(user, [item], key);
assert.deepEqual(m.parseGuestMergeAttempt(JSON.parse(JSON.stringify(original))), original);
assert.equal(m.mergePayload(original)[0].quantity, 2);
assert.equal(m.parseGuestMergeAttempt({ ...original, accountId: "another-user" }), null);
assert.equal(m.parseGuestMergeAttempt({ ...original, mergeId: "not-a-uuid" }), null);
assert.equal(
  m.parseGuestMergeAttempt({ ...original, lines: [{ ...original.lines[0], qty: 200 }] }),
  null,
);
assert.equal(
  m.parseGuestMergeAttempt({ ...original, lines: [original.lines[0], original.lines[0]] }),
  null,
);
assert.deepEqual(
  m.remainingGuestLines([{ ...item, qty: 4 }], original),
  [{ ...item, qty: 2 }],
  "Later guest additions remain after the original attempt is acknowledged",
);
assert.deepEqual(
  m.remainingGuestLines([item], original),
  [],
  "Original guest intention is consumed after successful RPC",
);
assert.equal(m.makeGuestMergeAttempt(user, [], key).lines.length, 0);
console.log("PASS: idempotent guest merge journal, account guard and quantity reconciliation");

// Run the production guest snapshot code with a serialized in-memory lock.
const mergeUrl = "data:text/javascript;base64," + Buffer.from(js).toString("base64");
const storageSource = readFileSync(
  new URL("../src/lib/guest-cart-storage.ts", import.meta.url),
  "utf8",
)
  .replace('from "@/lib/cart-model"', 'from "' + modelUrl + '"')
  .replace('from "@/lib/cart-merge-intent"', 'from "' + mergeUrl + '"');
const storageJs = ts.transpileModule(storageSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const cart = await import(
  "data:text/javascript;base64," + Buffer.from(storageJs).toString("base64")
);
const { CART_STORAGE_KEY } = await import(modelUrl);
const saved = new Map();
globalThis.localStorage = {
  getItem: (name) => saved.get(name) ?? null,
  setItem: (name, value) => saved.set(name, value),
  removeItem: (name) => saved.delete(name),
};
let queue = Promise.resolve();
const locks = {
  request(name, run) {
    assert.equal(name, CART_STORAGE_KEY);
    const result = queue.then(run);
    queue = result.catch(() => {});
    return result;
  },
};
Object.defineProperty(globalThis, "navigator", { value: { locks }, configurable: true });
const add = () => cart.changeGuestCart({ kind: "add", item });
const current = () => true;
const receipt = (line) => ({
  product_id: line.productId,
  variant_id: line.variantId ?? null,
  quantity: line.qty,
  guest_revision: line.guestRevision,
});
const first = receipt((await add())[0]);
assert.ok(first.guest_revision);
assert.equal(await cart.reconcilePaidGuestCart([], current), false);
assert.equal(
  await cart.reconcilePaidGuestCart([first], () => false),
  false,
  "Identity changes block cleanup",
);
assert.equal(await cart.reconcilePaidGuestCart([{ ...first, variant_id: user }], current), false);
assert.equal(await cart.reconcilePaidGuestCart([{ ...first, quantity: 1 }], current), false);
saved.set(m.GUEST_MERGE_STORAGE_KEY, JSON.stringify(original));
assert.equal(await cart.reconcilePaidGuestCart([first], current), false, "Pending merge wins");
saved.delete(m.GUEST_MERGE_STORAGE_KEY);

await Promise.all([add(), cart.reconcilePaidGuestCart([first], current)]);
assert.equal(cart.readGuestCart()[0].qty, 4, "An addition queued before cleanup survives");
await cart.changeGuestCart({ kind: "set", lineId: product, qty: 2 });
assert.equal(await cart.reconcilePaidGuestCart([first], current), false, "An edit back survives");
const second = receipt(cart.readGuestCart()[0]);
await cart.changeGuestCart({ kind: "remove", lineId: product });
const third = receipt((await add())[0]);
assert.equal(
  await cart.reconcilePaidGuestCart([second], current),
  false,
  "A re-added line survives",
);
await cart.changeGuestCart({ kind: "add", item: { ...item, lineId: key, productId: key } });
const lines = cart.readGuestCart();
saved.set(CART_STORAGE_KEY, JSON.stringify([...lines, null]));
assert.equal(
  await cart.reconcilePaidGuestCart([third], current),
  false,
  "Malformed storage stays untouched",
);
saved.set(CART_STORAGE_KEY, JSON.stringify({ version: 2, items: lines, appliedMergeId: key }));
navigator.locks = undefined;
assert.equal(
  await cart.reconcilePaidGuestCart([third], current),
  false,
  "No lock means no cleanup",
);
navigator.locks = locks;
assert.equal(await cart.reconcilePaidGuestCart([third], current), true);
assert.deepEqual(cart.readGuestCart(), [lines[1]], "Only the unchanged purchase is removed");
assert.equal(
  JSON.parse(saved.get(CART_STORAGE_KEY)).appliedMergeId,
  key,
  "Merge receipt is retained",
);
await add();
assert.equal(
  await cart.reconcilePaidGuestCart([third], current),
  false,
  "Replay leaves a new cart intact",
);
assert.equal(cart.readGuestCart().length, 2);
console.log("PASS: paid guest cart attribution, revision changes, interrupted merges and replay");
