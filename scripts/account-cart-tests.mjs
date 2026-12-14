import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

// Run the real hook and RPC wrapper in deterministic, local-only fixtures.
// No account, credential, network, payment or production write is involved.
function load(path, mocks = {}) {
  const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  runInNewContext(outputText, {
    exports,
    require(name) {
      if (!(name in mocks)) throw Error("Unmocked fixture import: " + name);
      return mocks[name];
    },
    console: { error() {}, warn() {}, log() {} },
    crypto: globalThis.crypto,
  }, { filename: path });
  return exports;
}
const model = load("src/lib/cart-model.ts");
const merge = load("src/lib/cart-merge-intent.ts", { "@/lib/cart-model": model });
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const productId = "33333333-3333-4333-8333-333333333333";
const product = { id: productId, slug: "hat", title: "Hat", price: 2, images: [""], vendorSlug: "store" };
const row = (qty) => ({ lineId: productId, productId, qty, price: 2, title: "Hat", slug: "hat", image: "", vendorSlug: "store", cartRevision: "local-fixture-revision" });
const clone = (value) => JSON.parse(JSON.stringify(value));
const pause = () => new Promise((resolve) => setImmediate(resolve));
function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

function harness(initial = A) {
  let auth = { user: initial ? { id: initial } : null, loading: false };
  let cursor = 0, scheduled = false, view, pendingEffects = [];
  const slots = [];
  const rows = new Map([[A, [row(2)]], [B, [row(7)]]]);
  const writes = [], reads = [];
  let writeHook, clearHook, failList = false;
  const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const schedule = () => {
    if (!scheduled) {
      scheduled = true;
      queueMicrotask(() => render());
    }
  };
  const react = {
    createContext: () => ({ Provider: Symbol("provider") }),
    useContext: () => view,
    useState(initial) {
      const i = cursor++;
      if (!slots[i]) {
        const slot = { value: typeof initial === "function" ? initial() : initial };
        slot.set = (v) => {
          const next = typeof v === "function" ? v(slot.value) : v;
          if (!Object.is(next, slot.value)) {
            slot.value = next;
            schedule();
          }
        };
        slots[i] = slot;
      }
      return [slots[i].value, slots[i].set];
    },
    useRef(initial) {
      const i = cursor++;
      return slots[i] ?? (slots[i] = { current: initial });
    },
    useCallback(fn, deps) {
      const i = cursor++;
      if (!same(slots[i]?.deps, deps)) slots[i] = { deps, fn };
      return slots[i].fn;
    },
    useEffect(fn, deps) {
      const i = cursor++;
      if (same(slots[i]?.deps, deps)) return;
      const old = slots[i];
      const slot = { deps, cleanup: undefined };
      slots[i] = slot;
      pendingEffects.push(() => {
        old?.cleanup?.();
        slot.cleanup = fn();
      });
    },
  };
  function commit(account, target, qty) {
    assert.equal(target.productId, productId);
    rows.set(account, qty ? [row(qty)] : []);
    return qty;
  }
  const accountCart = {
    async listAccountCartItems(account) {
      assert.ok(rows.has(account), "each read requires an explicit account");
      reads.push(account);
      if (failList) { failList = false; throw Error("lost list response"); }
      return clone(rows.get(account));
    },
    async setAccountCartItem(account, target, qty) {
      assert.ok(rows.has(account), "each write requires an explicit account");
      writes.push({ account, qty });
      return writeHook ? writeHook(account, target, qty, commit) : commit(account, target, qty);
    },
    async clearAccountCart(account) {
      assert.ok(rows.has(account));
      writes.push({ account, clear: true });
      const apply = () => { rows.set(account, []); };
      if (clearHook) await clearHook(account, apply);
      else apply();
    },
    async listPaidGuestCartLines() { return []; },
    async transferGuestCart() {},
  };
  const hooks = load("src/hooks/use-cart.tsx", {
    react, "react/jsx-runtime": { jsx: (_type, props) => props.value, jsxs: (_type, props) => props.value },
    sonner: { toast: { info() {}, error() {} } },
    "@/hooks/use-auth": { useAuth: () => auth },
    "@/lib/cart-model": model,
    "@/lib/guest-cart-storage": {
      async readGuestCart() { return []; },
      async changeGuestCart() { return []; },
      async reconcileGuestCart() {},
      async reconcilePaidGuestCart() { return false; },
      subscribeGuestCart() { return () => {}; },
    },
    "@/services/guest-payment": { getGuestPaymentContext: () => null },
    "@/services/account-cart": accountCart,
  });
  function render() {
    cursor = 0; scheduled = false; pendingEffects = [];
    view = hooks.CartProvider({ children: null });
    const effects = pendingEffects;
    pendingEffects = [];
    effects.forEach((effect) => effect());
  }
  render();
  return {
    get view() { return view; },
    rows, writes, reads,
    set writeHook(fn) { writeHook = fn; },
    set clearHook(fn) { clearHook = fn; },
    failNextList() { failList = true; },
    switchUser(id, loading = false) {
      auth = { user: id ? { id } : null, loading };
      render();
      return view;
    },
    async until(predicate, label) {
      for (let i = 0; i < 250; i++) {
        if (predicate(view)) return;
        await pause();
      }
      throw Error("Timed out: " + label + "; status=" + view.syncStatus + "; count=" + view.count);
    },
  };
}

{
  const h = harness();
  await h.until((v) => v.syncStatus === "ready", "initial A");
  let lost = true;
  h.writeHook = async (account, target, qty, commit) => {
    commit(account, target, qty);
    if (lost) { lost = false; throw Error("ack lost after commit"); }
    return qty;
  };
  h.view.add(product, 2);
  await h.until((v) => v.syncStatus === "error", "lost acknowledgement");
  assert.equal(h.rows.get(A)[0].qty, 4);
  h.view.add(product, 1);
  await h.until((v) => v.count === 5, "queued later addition");
  h.view.retrySync();
  await h.until((v) => v.syncStatus === "ready" && v.count === 5, "retry with later addition");
  assert.deepEqual(h.writes.map((w) => w.qty), [4, 4, 5]);
  assert.equal(h.rows.get(A)[0].qty, 5, "a lost ack does not add twice");
}
{
  const h = harness();
  await h.until((v) => v.syncStatus === "ready", "initial A");
  const barrier = deferred();
  h.writeHook = async (account, target, qty, commit) => {
    if (account === A) await barrier.promise;
    return commit(account, target, qty);
  };
  h.view.add(product, 1);
  await h.until((v) => v.syncStatus === "syncing", "checkout blocked during write");
  assert.equal(h.writes.length, 1);
  const firstB = h.switchUser(B);
  assert.equal(firstB.count, 0, "old account masked before the new effect");
  assert.equal(firstB.syncStatus, "syncing");
  await h.until((v) => v.syncStatus === "ready" && v.count === 7, "hydrate B independently");
  h.view.add(product, 1);
  await h.until((v) => v.syncStatus === "ready" && v.count === 8, "B write is not stranded behind A");
  barrier.resolve();
  await pause(); await pause();
  assert.deepEqual(h.writes.map((w) => [w.account, w.qty]), [[A, 3], [B, 8]]);
  assert.equal(h.rows.get(A)[0].qty, 3);
  assert.equal(h.rows.get(B)[0].qty, 8);
  assert.equal(h.view.count, 8, "A acknowledgement cannot overwrite B");
}
{
  const h = harness();
  await h.until((v) => v.syncStatus === "ready", "initial A");
  const barrier = deferred();
  let first = true;
  h.writeHook = async (account, target, qty, commit) => {
    if (first) { first = false; await barrier.promise; }
    return commit(account, target, qty);
  };
  h.view.add(product, 1);
  await h.until((v) => v.syncStatus === "syncing", "A pending");
  const reads = h.reads.length;
  h.view.retrySync();
  await pause(); await pause();
  assert.equal(h.reads.length, reads, "same-account retry waits for older write");
  assert.equal(h.writes.length, 1);
  barrier.resolve();
  await h.until((v) => v.syncStatus === "ready" && v.count === 3, "same-account retry");
  assert.deepEqual(h.writes.map((w) => w.qty), [3, 3]);
}
{
  const h = harness();
  await h.until((v) => v.syncStatus === "ready", "initial A");
  h.failNextList();
  h.view.add(product, 1);
  await h.until((v) => v.syncStatus === "error", "list failure after ack");
  h.view.retrySync();
  await h.until((v) => v.syncStatus === "ready" && v.count === 3, "reload after list failure");
  assert.equal(h.writes.length, 1, "an acknowledged write is not sent again");
}
{
  const h = harness();
  await h.until((v) => v.syncStatus === "ready", "initial A");
  let lost = true;
  h.clearHook = async (_account, apply) => {
    apply();
    if (lost) { lost = false; throw Error("lost clear ack"); }
  };
  h.view.clear();
  await h.until((v) => v.syncStatus === "error", "clear ack lost");
  h.view.add(product, 2);
  h.view.retrySync();
  await h.until((v) => v.syncStatus === "ready" && v.count === 2, "clear and later add");
  assert.deepEqual(h.writes, [{ account: A, clear: true }, { account: A, clear: true }, { account: A, qty: 2 }]);
  h.view.remove(productId);
  await h.until((v) => v.syncStatus === "ready" && v.count === 0, "remove");
  assert.equal(h.writes.at(-1).qty, 0);
}
console.log("PASS: account cart absolute retry, later intent, account switch, same-account write barrier, reload, clear/remove, checkout gate and view isolation");

// Exercise the real service's session check and per-RPC Authorization header
// with synthetic identities; the fixture never reaches any real service.
let identity = A, flipOnRpc = false, malformed = false;
const calls = [];
const service = load("src/services/account-cart.ts", {
  "@/lib/cart-model": model,
  "@/lib/cart-merge-intent": merge,
  "@/integrations/supabase/client": {
    supabase: {
      auth: { async getSession() { return { data: { session: { user: { id: identity }, access_token: "fixture-" + identity } }, error: null }; } },
      rpc(name, args) {
        if (flipOnRpc) { identity = B; flipOnRpc = false; }
        return {
          async setHeader(header, value) {
            calls.push({ name, args, header, value });
            return { data: name === "set_my_cart_item" ? (malformed ? {} : { quantity: args._quantity }) : [], error: null };
          },
        };
      },
    },
  },
});
flipOnRpc = true;
assert.equal(await service.setAccountCartItem(A, row(2), 2), 2);
assert.equal(calls[0].value, "Bearer fixture-" + A);
assert.equal(identity, B);
await assert.rejects(service.setAccountCartItem(A, row(2), 3), /account changed/);
await assert.rejects(service.clearAccountCart(A), /account changed/);
await assert.rejects(service.listAccountCartItems(A), /account changed/);
assert.equal(calls.length, 1, "wrong-account operations never dispatch");
await service.listAccountCartItems(B);
await service.clearAccountCart(B);
assert.ok(calls.slice(1).every((call) => call.value === "Bearer fixture-" + B));
malformed = true;
await assert.rejects(service.setAccountCartItem(B, row(2), 2), /valid quantity/);
console.log("PASS: actual account RPC wrapper pins identity and rejects invalid acknowledgements");
