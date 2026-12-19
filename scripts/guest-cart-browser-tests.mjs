import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import ts from "typescript";

const base = "http://localhost:8184/";
const modules = new Map();
for (const name of ["cart-model", "cart-merge-intent", "guest-cart-storage"]) {
  const source = await readFile(new URL("../src/lib/" + name + ".ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  modules.set("/" + name, outputText.replaceAll('"@/lib/', '"/'));
}
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || "google-chrome",
  headless: true,
});
const owner = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const product = "33333333-3333-4333-8333-333333333333";
const key = "99999999-9999-4999-8999-999999999999";
const item = { lineId: product, productId: product, qty: 2, price: 2, title: "Hat", slug: "hat", image: "", vendorSlug: "store" };
const receipt = (line) => ({
  product_id: line.productId, variant_id: line.variantId ?? null,
  quantity: line.qty, guest_revision: line.guestRevision,
});
const read = (page) => page.evaluate(() => window.cart.readGuestCart());
const change = (page, change) => page.evaluate((change) => window.cart.changeGuestCart(change), change);
const add = (page) => change(page, { kind: "add", item });
const sync = (page, id = owner) => page.evaluate((id) =>
  window.cart.reconcileGuestCart(id, window.sendMerge, () => true), id);
const paid = (page, lines, current = true) => page.evaluate(({ lines, current }) =>
  window.cart.reconcilePaidGuestCart(lines, () => current), { lines, current });

async function fixture(legacy = null, journal = null) {
  const context = await browser.newContext();
  await context.route(base + "**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") await route.fulfill({ contentType: "text/html", body: "<title>1LV cart test</title>" });
    else if (modules.has(path)) await route.fulfill({ contentType: "application/javascript", body: modules.get(path) });
    else await route.abort();
  });
  const attempts = [];
  await context.exposeFunction("sendMerge", async (attempt) => {
    attempts.push(attempt);
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
  async function init(page) {
    await page.goto(base);
    await page.evaluate(async () => { window.cart = await import("/guest-cart-storage"); });
  }
  const first = await context.newPage();
  await init(first);
  await first.evaluate(({ legacy, journal }) => {
    if (legacy !== null) localStorage.setItem("1lvca:cart:v1", JSON.stringify(legacy));
    if (journal !== null) localStorage.setItem("1lvca:guest-merge:v1", JSON.stringify(journal));
  }, { legacy, journal });
  const second = await context.newPage();
  await init(second);
  // Direct fixture writes are finished before opening the transactional store.
  await second.waitForFunction(({ legacy, journal }) =>
    localStorage.getItem("1lvca:cart:v1") === (legacy === null ? null : JSON.stringify(legacy)) &&
    localStorage.getItem("1lvca:guest-merge:v1") === (journal === null ? null : JSON.stringify(journal)),
  { legacy, journal });
  return { context, first, second, attempts, init };
}

async function rawState(page, mutate = null) {
  return page.evaluate(async (mutate) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("1lvca-guest-cart", 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction("cart", "readwrite");
        const store = tx.objectStore("cart");
        const req = store.get("state");
        let state;
        req.onsuccess = () => {
          state = req.result;
          if (mutate === "corrupt") { state.original.push(null); store.put(state, "state"); }
          if (mutate === "repair") { state.original.pop(); store.put(state, "state"); }
        };
        tx.oncomplete = () => resolve(state);
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }, mutate);
}

try {
  const { context, first, second, attempts, init } = await fixture([item]);
  assert.equal((await read(first))[0].qty, 2, "legacy cart migrated");
  await Promise.all([sync(first), sync(second)]);
  assert.equal(attempts.length, 1, "two tabs share one transfer");
  assert.deepEqual(await read(first), []);
  assert.deepEqual(await read(second), []);
  assert.deepEqual(await first.evaluate(() => JSON.parse(localStorage.getItem("1lvca:cart:v1"))), [item], "legacy backup remains untouched");

  async function concurrentAdd(previous) {
    const results = await Promise.all([add(first), add(second)]);
    const quantities = results.map((lines) => lines[0].qty).sort((a, b) => a - b);
    assert.deepEqual(quantities, [previous + 2, previous + 4], "both additions committed");
    const latest = results.find((lines) => lines[0].qty === previous + 4)[0];
    assert.ok(latest.guestRevision);
    const durable = JSON.parse(JSON.stringify([latest]));
    for (const page of [first, second]) assert.deepEqual(await read(page), durable);
  }
  await concurrentAdd(0);
  await assert.rejects(first.evaluate((id) => window.cart.reconcileGuestCart(id, async (attempt) => {
    await window.sendMerge(attempt);
    throw Error("lost acknowledgement");
  }, () => true), owner), /lost acknowledgement/);
  await assert.rejects(sync(second, other), /account that started/);
  await add(second);
  // Reload the first tab; the durable pending id survives and is retried once.
  await init(first);
  await sync(first);
  assert.deepEqual(attempts[1], attempts[2], "retry recovers the original transfer");
  assert.equal((await read(first))[0].qty, 2, "later additions survive recovery");

  // Inject a transaction failure after the RPC, not a fake localStorage cleanup.
  await assert.rejects(first.evaluate(async (id) => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (value.pending === null && value.appliedMergeId !== null) throw Error("commit interrupted");
      return put.call(this, value, key);
    };
    try { await window.cart.reconcileGuestCart(id, window.sendMerge, () => true); }
    finally { IDBObjectStore.prototype.put = put; }
  }, owner), /commit interrupted/);
  assert.ok((await rawState(second)).pending, "aborted commit retains pending receipt");
  assert.equal((await read(second))[0].qty, 2, "aborted commit retains cart");
  await add(second);
  await sync(second);
  assert.deepEqual(attempts[3], attempts[4], "same merge id retried after abort");
  assert.equal((await read(first))[0].qty, 2, "add after interrupted commit survives");
  await sync(first);
  assert.notEqual(attempts[4].mergeId, attempts[5].mergeId);
  assert.deepEqual(await read(second), []);
  for (let previous = 0; previous < 96; previous += 4) await concurrentAdd(previous);
  assert.equal((await read(first))[0].qty, 96);
  await init(second);
  assert.equal((await read(second))[0].qty, 96, "reload reads current committed cart");
  console.log("PASS: 25 concurrent addition pairs, durable snapshots, reload, account switch, lost response and aborted commit");
  await context.close();

  // Legacy partial cleanup: the receipt was already consumed but its old key
  // survived. Import the unconsumed later cart once, never resend that receipt.
  const prior = { version: 1, accountId: owner, mergeId: key, lines: [{ lineId: product, productId: product, qty: 2 }] };
  const migrated = await fixture({ version: 2, items: [item], appliedMergeId: key }, prior);
  assert.equal((await read(migrated.first))[0].qty, 2);
  await sync(migrated.second);
  assert.equal(migrated.attempts.length, 1);
  assert.notEqual(migrated.attempts[0].mergeId, key);
  assert.deepEqual(await read(migrated.first), []);
  await migrated.context.close();

  // Pending legacy attempt without receipt must be preserved on import.
  const pending = await fixture([item], prior);
  await assert.rejects(sync(pending.second, other), /account that started/);
  await sync(pending.first);
  assert.deepEqual(pending.attempts, [prior]);
  assert.deepEqual(await read(pending.second), []);
  await pending.context.close();

  // An acknowledged retry must not consume new intent that happens to use
  // the same line id as a removed or reduced submitted line.
  const edits = await fixture();
  for (const kind of ["remove", "clear", "set"]) {
    await add(edits.first);
    const before = edits.attempts.length;
    await assert.rejects(edits.first.evaluate((id) => window.cart.reconcileGuestCart(id, async (attempt) => {
      await window.sendMerge(attempt);
      throw Error("lost acknowledgement after edits fixture");
    }, () => true), owner), /lost acknowledgement after edits fixture/);
    if (kind === "set") {
      await add(edits.second);
      await change(edits.second, { kind: "set", lineId: product, qty: 2 });
    } else {
      await change(edits.second, kind === "remove" ? { kind, lineId: product } : { kind });
      await add(edits.second);
    }
    assert.equal((await read(edits.first))[0].qty, 2);
    await edits.init(edits.first);
    await sync(edits.first);
    assert.deepEqual(edits.attempts[before], edits.attempts[before + 1], "retry preserves immutable attempt");
    assert.equal((await read(edits.second))[0].qty, 2, kind + " preserves subsequent intent");
    await sync(edits.second);
    assert.notEqual(edits.attempts[before + 1].mergeId, edits.attempts[before + 2].mergeId);
    assert.deepEqual(await read(edits.first), []);
  }
  await edits.context.close();
  console.log("PASS: pending merge retry preserves remove/re-add, clear/re-add and reduced quantity intent");

  // Original paid-line assertions, now against real transactional storage.
  const f = await fixture({ version: 2, items: [], appliedMergeId: key });
  const a = f.first, b = f.second;
  const firstReceipt = receipt((await add(a))[0]);
  assert.ok(firstReceipt.guest_revision);
  assert.equal(await paid(a, []), false);
  assert.equal(await paid(a, [firstReceipt], false), false, "identity changes block cleanup");
  assert.equal(await paid(a, [{ ...firstReceipt, variant_id: owner }]), false);
  assert.equal(await paid(a, [{ ...firstReceipt, quantity: 1 }]), false);
  await assert.rejects(a.evaluate((id) => window.cart.reconcileGuestCart(id, async () => {
    throw Error("pending fixture");
  }, () => true), owner), /pending fixture/);
  assert.equal(await paid(b, [firstReceipt]), false, "pending merge wins");
  await sync(a);
  const fresh = receipt((await add(a))[0]);
  await a.evaluate(({ item, fresh }) => Promise.all([
    window.cart.changeGuestCart({ kind: "add", item }),
    window.cart.reconcilePaidGuestCart([fresh], () => true),
  ]), { item, fresh });
  assert.equal((await read(a))[0].qty, 4, "addition queued before cleanup survives");
  await change(a, { kind: "set", lineId: product, qty: 2 });
  assert.equal(await paid(a, [fresh]), false, "edit back survives");
  const secondReceipt = receipt((await read(a))[0]);
  await change(a, { kind: "remove", lineId: product });
  const thirdReceipt = receipt((await add(a))[0]);
  assert.equal(await paid(b, [secondReceipt]), false, "re-added line survives");
  await change(a, { kind: "add", item: { ...item, lineId: key, productId: key } });
  const lines = await read(a);
  await rawState(a, "corrupt");
  assert.equal(await paid(b, [thirdReceipt]), false, "malformed storage stays untouched");
  await rawState(a, "repair");
  const noLock = await a.evaluate(async (line) => {
    Object.defineProperty(navigator, "locks", { configurable: true, value: undefined });
    try { return await window.cart.reconcilePaidGuestCart([line], () => true); }
    finally { Reflect.deleteProperty(navigator, "locks"); }
  }, thirdReceipt);
  assert.equal(noLock, false, "no lock means no paid cleanup");
  const mergeReceipt = (await rawState(a)).appliedMergeId;
  assert.equal(await paid(b, [thirdReceipt]), true);
  assert.deepEqual(await read(a), [lines[1]], "only unchanged purchase is removed");
  assert.equal((await rawState(b)).appliedMergeId, mergeReceipt, "merge receipt retained");
  await add(a);
  assert.equal(await paid(b, [thirdReceipt]), false, "replay leaves a new cart intact");
  assert.equal((await read(a)).length, 2);
  console.log("PASS: paid guest cart attribution, exact revision, malformed data, pending merge, no-lock and replay");
  await f.context.close();

  // Legacy writers and disappearing IDB must fail closed, never replay stale cart.
  const conflict = await fixture([item]);
  await read(conflict.first);
  await conflict.second.evaluate(() => localStorage.setItem("1lvca:cart:v1", "[]"));
  await assert.rejects(read(conflict.second), /older tab changed/);
  await conflict.context.close();

  const missing = await fixture([item]);
  await read(missing.first);
  await missing.first.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase("1lvca-guest-cart");
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error("test database blocked"));
  }));
  await assert.rejects(read(missing.first), /missing after migration/);
  await missing.context.close();
  console.log("PASS: one-time migration, legacy pending/consumed receipts, conflicting older writer and missing database");
} finally {
  await browser.close();
}
