// Exercise the actual POST handler offline. The database adapter models the
// claim and query contract only. pgTAP covers the PostgreSQL implementation.
import assert from "node:assert/strict";
import { createHmac, randomBytes, webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const file = new URL("../src/routes/api/public/webhooks.stripe.ts", import.meta.url);
const route = ts.transpileModule(readFileSync(file, "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;

const secret = randomBytes(32).toString("hex");
const orderId = "11111111-1111-4111-8111-111111111111";
const refundId = "22222222-2222-4222-8222-222222222222";
const payment = {
  id: "pi_local",
  amount_received: 2519,
  currency: "cad",
  metadata: { order_id: orderId },
};
const smtpPayment = {
  ...payment,
  metadata: { ...payment.metadata, receipt_channel: "1lv_smtp_v1" },
};
const refund = {
  id: "re_local",
  amount: 519,
  currency: "cad",
  status: "succeeded",
  metadata: { order_id: orderId, refund_record_id: refundId },
};
const charge = {
  id: "ch_local",
  payment_intent: payment.id,
  amount: 2519,
  currency: "cad",
  metadata: payment.metadata,
  refunds: { data: [refund] },
};

function sign(body, offset = 0) {
  const timestamp = Math.floor(Date.now() / 1000) + offset;
  const hash = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return `t=${timestamp},v1=${hash}`;
}

function fixture(status = "unpaid") {
  const order = {
    id: orderId,
    order_number: "1LV-LOCAL",
    stripe_payment_intent_id: payment.id,
    total: "25.19",
    currency: "CAD",
    payment_status: status,
    status: "pending",
    inventory_committed_at: null,
  };
  const vendor = {
    id: "vendor_local",
    stripe_customer_id: "cus_local",
    stripe_subscription_id: "sub_current",
    subscription_status: "active",
  };
  const tables = {
    vendors: [vendor],
    orders: [order],
    user_roles: [{ role: "admin", user_id: "local-admin" }],
    notifications: [],
    stripe_event_log: [],
    refund_records: [{ id: refundId, order_id: orderId, amount: "5.19", currency: "CAD" }],
  };
  const state = {
    claims: 0,
    commits: [],
    refunds: [],
    receipts: [],
    inventory: () => ({ data: true }),
    notifications: () => tables.notifications.map((row) => row.kind),
    events: tables.stripe_event_log,
    vendor,
    order,
  };
  const db = {
    rpc(name, args) {
      switch (name) {
        case "claim_stripe_event": {
          state.claims++;
          assert.equal(args._id, args._payload.id);
          assert.equal(args._type, args._payload.type);
          const existing = state.events.find((e) => e.id === args._id);
          if (existing && existing.status !== "failed") return { data: false };
          if (existing) existing.status = "processing";
          else state.events.push({ id: args._id, status: "processing" });
          return { data: true };
        }
        case "commit_order_inventory":
          state.commits.push(args._order_id);
          return state.inventory();
        case "finalize_refund_accounting":
          state.refunds.push({ ...args });
          return { data: { ok: true } };
        default:
          throw new Error(`Unexpected RPC ${name}`);
      }
    },
    from(table) {
      assert.ok(Object.hasOwn(tables, table), `Unexpected table ${table}`);
      let rows = tables[table];
      let patch;
      function result() {
        if (patch) rows.forEach((row) => Object.assign(row, patch));
        return rows.map((row) => ({ ...row }));
      }
      return {
        select() {
          return this;
        },
        update(values) {
          patch = values;
          return this;
        },
        insert(values) {
          rows.push(...values);
          return { error: null };
        },
        eq(key, value) {
          return this.in(key, [value]);
        },
        is(key, value) {
          return this.eq(key, value);
        },
        in(key, values) {
          rows = rows.filter((row) => values.includes(row[key]));
          return this;
        },
        maybeSingle() {
          assert.ok(rows.length <= 1);
          return { data: result()[0] ?? null };
        },
        then(resolve) {
          if (patch && table === "orders" && state.rejectOrderUpdate) {
            resolve({ error: new Error("local order update failure") });
          } else {
            resolve({ data: result() });
          }
        },
      };
    },
  };

  // Only inject local dependencies. There is no real process.env, fetch,
  // payment provider, SMTP transport or Supabase client in this context.
  const env = { STRIPE_WEBHOOK_SECRET: secret };
  const exports = {};
  runInNewContext(
    route,
    {
      exports,
      process: { env },
      crypto: webcrypto,
      Response,
      TextEncoder,
      TextDecoder,
      require(name) {
        if (name === "@tanstack/react-router") return { createFileRoute: () => (config) => config };
        if (name === "@/integrations/supabase/client.server") return { supabaseAdmin: db };
        if (name === "@/lib/order-receipt.server") {
          return {
            async deliverOrderReceipt(client, ...args) {
              assert.equal(client, db);
              assert.equal(order.payment_status, "paid");
              state.receipts.push(args);
              if (state.rejectReceipt) throw new Error("local receipt failure");
            },
          };
        }
        throw new Error(`Unexpected import ${name}`);
      },
    },
    { filename: file.pathname },
  );

  function post(body, signature = sign(body), headers = {}) {
    const request = new Request("https://offline.invalid/api/public/webhooks/stripe", {
      method: "POST",
      body,
      headers: signature ? { ...headers, "stripe-signature": signature } : headers,
    });
    return exports.Route.server.handlers.POST({ request });
  }
  function deliver(object = payment, type = "payment_intent.succeeded", id = "evt_local") {
    return post(JSON.stringify({ id, type, data: { object } }));
  }
  return Object.assign(state, { env, post, deliver });
}

test("missing configuration and invalid, stale, future or altered signatures never claim events", async () => {
  const f = fixture();
  const body = JSON.stringify({
    id: "evt_bad",
    type: "payment_intent.succeeded",
    data: { object: payment },
  });
  for (const signature of [
    null,
    sign(body).replace("v1=", "v0="),
    sign(body + " "),
    sign(body, -400),
    sign(body, 400),
  ]) {
    assert.equal((await f.post(body, signature)).status, 401);
  }
  delete f.env.STRIPE_WEBHOOK_SECRET;
  assert.equal((await f.post(body)).status, 503);
  assert.equal(f.claims, 0);
});

test("bad JSON, malformed events and both oversize paths stop before database access", async () => {
  const f = fixture();
  assert.equal((await f.post("{")).status, 400);
  assert.equal((await f.post("{}")).status, 400);
  assert.equal((await f.deliver([])).status, 400);
  assert.equal((await f.post("{}", sign("{}"), { "content-length": "1048577" })).status, 413);
  assert.equal((await f.post("x".repeat(1048577))).status, 413);
  assert.equal(f.claims, 0);
});

test("a rotated signature succeeds and a replay has no second inventory effect", async () => {
  const f = fixture();
  const body = JSON.stringify({
    id: "evt_local",
    type: "payment_intent.succeeded",
    data: { object: payment },
  });
  const response = await f.post(body, `v1=${"0".repeat(64)},${sign(body)}`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { received: true });
  assert.equal(f.order.payment_status, "paid");
  assert.equal(f.order.status, "processing");
  assert.equal(f.events[0].status, "processed");
  assert.deepEqual(await (await f.deliver()).json(), { received: true, duplicate: true });
  assert.equal(f.claims, 2);
  assert.deepEqual(f.receipts, []);
  assert.deepEqual(f.commits, [orderId]);
  assert.deepEqual(f.notifications(), []);
});

for (const [label, changes, alert] of [
  ["amount", { amount_received: 2518 }, "stripe_payment_amount_mismatch"],
  ["currency", { currency: "usd" }, "stripe_payment_amount_mismatch"],
  ["intent", { id: "pi_elsewhere" }, "stripe_payment_order_mismatch"],
  ["order", { metadata: { order_id: refundId } }, "stripe_payment_order_mismatch"],
]) {
  test(`signed ${label} mismatch alerts an admin without fulfillment`, async () => {
    const f = fixture();
    assert.equal((await f.deliver({ ...smtpPayment, ...changes })).status, 200);
    assert.equal(f.order.payment_status, "unpaid");
    assert.deepEqual(f.commits, []);
    assert.deepEqual(f.receipts, []);
    assert.deepEqual(f.notifications(), [alert]);
  });
}

test("released inventory leaves signed payment pending review", async () => {
  const f = fixture();
  f.inventory = () => ({ data: false });
  assert.equal((await f.deliver(smtpPayment)).status, 200);
  assert.deepEqual(f.receipts, []);
  assert.equal(f.order.payment_status, "paid");
  assert.equal(f.order.status, "pending");
  assert.deepEqual(f.notifications(), ["inventory_payment_conflict"]);
});

test("inventory error fails the event and a signed retry can complete", async () => {
  const f = fixture();
  f.inventory = () => ({ error: new Error("local fixture") });
  assert.equal((await f.deliver()).status, 500);
  assert.equal(f.events[0].status, "failed");
  assert.equal(f.order.payment_status, "unpaid");
  f.inventory = () => ({ data: true });
  assert.equal((await f.deliver()).status, 200);
  assert.equal(f.events[0].status, "processed");
  assert.equal(f.order.payment_status, "paid");
});

test("failed-payment database errors leave a retryable event", async () => {
  const f = fixture();
  f.rejectOrderUpdate = true;
  assert.equal((await f.deliver(payment, "payment_intent.payment_failed")).status, 500);
  assert.equal(f.events[0].status, "failed");
  assert.equal(f.order.payment_status, "unpaid");
  f.rejectOrderUpdate = false;
  assert.equal((await f.deliver(payment, "payment_intent.payment_failed")).status, 200);
  assert.equal(f.events[0].status, "processed");
  assert.equal(f.order.payment_status, "failed");
  assert.deepEqual(f.commits, []);
});

test("late success, failure and cancellation preserve settled and refunded orders", async () => {
  for (const status of ["paid", "partially_refunded", "refunded"]) {
    const f = fixture(status);
    for (const type of [
      "payment_intent.succeeded",
      "payment_intent.payment_failed",
      "payment_intent.canceled",
    ]) {
      assert.equal((await f.deliver(payment, type, "evt_" + type)).status, 200);
      assert.equal(f.order.payment_status, status);
    }
    assert.deepEqual(f.commits, []);
    assert.deepEqual(f.notifications(), ["stripe_payment_cancel_after_commit"]);
  }
});

test("a concurrent refund between inventory and order update wins", async () => {
  const f = fixture();
  f.inventory = () => {
    f.order.payment_status = "refunded";
    return { data: true };
  };
  assert.equal((await f.deliver(smtpPayment)).status, 200);
  assert.deepEqual(f.receipts, []);
  assert.equal(f.order.payment_status, "refunded");
});

test("matching partial refund calls the accounting finalizer once across replay", async () => {
  const f = fixture("paid");
  assert.equal((await f.deliver(charge, "charge.refunded")).status, 200);
  assert.equal((await (await f.deliver(charge, "charge.refunded")).json()).duplicate, true);
  assert.deepEqual(f.refunds, [{ _refund_id: refundId, _stripe_refund_id: refund.id }]);
  assert.deepEqual(f.notifications(), []);
});

test("unmatched charge and untracked refund never enter accounting", async () => {
  const f = fixture("paid");
  assert.equal((await f.deliver({ ...charge, amount: 99 }, "charge.refunded")).status, 200);
  const changed = { ...charge, refunds: { data: [{ ...refund, amount: 520 }] } };
  assert.equal((await f.deliver(changed, "charge.refunded", "evt_other")).status, 200);
  assert.deepEqual(f.refunds, []);
  assert.deepEqual(f.notifications(), [
    "stripe_refund_order_mismatch",
    "stripe_external_refund_detected",
  ]);
});

test("only eligible marked payments reach the local receipt adapter, once across a replay", async () => {
  const f = fixture();
  assert.equal((await f.deliver(smtpPayment)).status, 200);
  assert.equal((await (await f.deliver(smtpPayment)).json()).duplicate, true);
  assert.deepEqual(f.receipts, [[orderId, payment.id, 2519, "cad"]]);

  const providerReceipt = fixture();
  assert.equal(
    (await providerReceipt.deliver({ ...smtpPayment, receipt_email: "local@example.invalid" }))
      .status,
    200,
  );
  assert.deepEqual(providerReceipt.receipts, []);
  for (const status of ["refunded", "partially_refunded"]) {
    const refunded = fixture(status);
    assert.equal((await refunded.deliver(smtpPayment)).status, 200);
    assert.deepEqual(refunded.receipts, []);
  }
});

test("receipt retry after payment never re-commits inventory", async () => {
  const f = fixture();
  f.rejectReceipt = true;
  assert.equal((await f.deliver(smtpPayment)).status, 500);
  assert.equal(f.events[0].status, "failed");
  assert.equal(f.order.payment_status, "paid");
  f.rejectReceipt = false;
  assert.equal((await f.deliver(smtpPayment)).status, 200);
  assert.equal(f.events[0].status, "processed");
  assert.equal(f.receipts.length, 2);
  assert.deepEqual(f.commits, [orderId]);
});

test("stale vendor events cannot replace or cancel the active subscription", async () => {
  const f = fixture();
  const old = { id: "sub_old", metadata: { vendor_id: f.vendor.id } };
  const before = { ...f.vendor };
  assert.equal((await f.deliver(old, "customer.subscription.updated")).status, 200);
  assert.equal((await f.deliver(old, "customer.subscription.deleted", "evt_delete")).status, 200);
  assert.deepEqual(f.vendor, before);
  assert.deepEqual(f.notifications(), [
    "stripe_subscription_event_conflict",
    "stripe_stale_subscription_deleted",
  ]);
});
