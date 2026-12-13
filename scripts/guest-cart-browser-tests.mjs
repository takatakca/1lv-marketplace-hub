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
try {
  const context = await browser.newContext();
  await context.route(base + "**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") {
      await route.fulfill({ contentType: "text/html", body: "<title>1LV cart test</title>" });
    } else if (modules.has(path)) {
      await route.fulfill({ contentType: "application/javascript", body: modules.get(path) });
    } else {
      await route.abort();
    }
  });
  const [first, second] = await Promise.all([context.newPage(), context.newPage()]);
  const attempts = [];
  await context.exposeFunction("sendMerge", async (attempt) => {
    attempts.push(attempt);
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
  for (const page of [first, second]) {
    await page.goto(base);
    await page.evaluate(async () => { window.cart = await import("/guest-cart-storage"); });
  }
  const owner = "11111111-1111-4111-8111-111111111111";
  const other = "22222222-2222-4222-8222-222222222222";
  const product = "33333333-3333-4333-8333-333333333333";
  const item = { lineId: product, productId: product, qty: 2, price: 2, title: "Hat", slug: "hat", image: "", vendorSlug: "store" };
  const sync = (page, id) => page.evaluate((id) =>
    window.cart.reconcileGuestCart(id, window.sendMerge, () => true), id);
  const add = (page) => page.evaluate((item) => window.cart.changeGuestCart({ kind: "add", item }), item);
  const read = () => first.evaluate(() => window.cart.readGuestCart());
  // A Web Lock serializes mutations. The other renderer may still be applying
  // the storage event. Check both write results before waiting for both views.
  async function concurrentAdd(previous) {
    const results = await Promise.all([add(first), add(second)]);
    const quantities = results.map((lines) => lines[0].qty).sort((a, b) => a - b);
    assert.deepEqual(quantities, [previous + 2, previous + 4], "both additions committed");
    const latest = results.find((lines) => lines[0].qty === previous + 4)[0];
    assert.ok(latest.guestRevision);
    await Promise.all([first, second].map((page) => page.waitForFunction((expected) => {
      const lines = window.cart.readGuestCart();
      return lines.length === 1 && lines[0].qty === expected.qty &&
        lines[0].guestRevision === expected.guestRevision;
    }, latest, { timeout: 5000 })));
    // JSON storage omits optional properties such as cartRevision: undefined.
    assert.deepEqual(await read(), JSON.parse(JSON.stringify([latest])));
  }

  await first.evaluate((item) => localStorage.setItem("1lvca:cart:v1", JSON.stringify([item])), item);
  await Promise.all([sync(first, owner), sync(second, owner)]);
  assert.equal(attempts.length, 1, "two tabs share one transfer");
  assert.deepEqual(await read(), []);

  await concurrentAdd(0);
  assert.equal((await read())[0].qty, 4, "concurrent additions survive");
  await assert.rejects(first.evaluate((id) => window.cart.reconcileGuestCart(id, async (attempt) => {
    await window.sendMerge(attempt);
    throw Error("lost acknowledgement");
  }, () => true), owner), /lost acknowledgement/);
  await assert.rejects(sync(second, other), /account that started/);
  await add(second);
  await sync(second, owner);
  assert.deepEqual(attempts[1], attempts[2], "a retry recovers the original transfer");
  assert.equal((await read())[0].qty, 2, "later additions survive recovery");

  await assert.rejects(first.evaluate(async (id) => {
    const remove = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (key) {
      if (key === "1lvca:guest-merge:v1") throw Error("cleanup interrupted");
      return remove.call(this, key);
    };
    try {
      await window.cart.reconcileGuestCart(id, window.sendMerge, () => true);
    } finally {
      Storage.prototype.removeItem = remove;
    }
  }, owner), /cleanup interrupted/);
  // Another tab recovers the interrupted cleanup after a new guest addition.
  await add(second);
  await sync(second, owner);
  assert.equal(attempts.length, 5);
  assert.notEqual(attempts[3].mergeId, attempts[4].mergeId);
  assert.deepEqual(await read(), []);
  for (let previous = 0; previous < 28; previous += 4) await concurrentAdd(previous);
  assert.equal((await read())[0].qty, 28);
  console.log("PASS: 8 concurrent addition pairs, both results and both tab snapshots");
  console.log("PASS: concurrent tabs, account switch, lost response and interrupted guest-cart cleanup");
} finally {
  await browser.close();
}
