import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import ts from "typescript";

// No network modules are available in this sandbox. Exercise the real transport
// options and message composition with a faked, single-recipient SMTP adapter.
const code = ts.transpileModule(
  readFileSync(new URL("../src/lib/order-receipt.server.ts", import.meta.url), "utf8"),
  {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  },
).outputText;
const env = {
  ORDER_RECEIPTS_SMTP_ENABLED: "true",
  SMTP_PORT: "587",
  SMTP_HOST: "smtp.example.invalid",
  SMTP_USER: "account",
  SMTP_PASS: "private-fixture",
  SMTP_FROM: "receipt@example.invalid",
};
const order = "67fdc087-3592-4725-bec5-40000cc32507";
const to = "client@example.invalid";
function fixture({ recipient = to, state = "claimed", save = true, fail, reply } = {}) {
  const exports = {};
  const messages = [],
    calls = [];
  runInNewContext(code, {
    exports,
    require(name) {
      assert.equal(name, "nodemailer");
      return {
        createTransport(settings) {
          return {
            async sendMail(message) {
              messages.push({ settings, message });
              if (fail) throw fail;
              return reply ?? { accepted: [message.to], rejected: [] };
            },
          };
        },
      };
    },
  });
  const db = {
    async rpc(name, args) {
      calls.push({ name, args });
      if (name === "claim_order_receipt") {
        assert.equal(args._intent_id, "pi_local");
        assert.equal(args._cents, 1234);
        assert.equal(args._currency, "cad");
        return {
          data: { state, email: recipient, order_number: "1LV-123456789", claim_id: "token" },
        };
      }
      assert.equal(name, "finish_order_receipt");
      assert.equal(args._claim_id, "token");
      assert.equal(args._order_id, order);
      return { data: save };
    },
  };
  return {
    ready: exports.receiptSmtpReady,
    calls,
    messages,
    run: (overrides = {}) =>
      exports.deliverOrderReceipt(db, order, "pi_local", 1234, "cad", { ...env, ...overrides }),
  };
}

for (const port of ["465", "587"]) {
  test("SMTP TLS " + port + " and minimal trilingual receipt", async () => {
    const f = fixture();
    await f.run({ SMTP_PORT: port });
    assert.equal(f.messages.length, 1);
    const { settings, message } = f.messages[0];
    assert.equal(settings.secure, port === "465");
    assert.equal(settings.requireTLS, true);
    assert.equal(settings.tls.minVersion, "TLSv1.2");
    assert.equal(settings.auth.pass, env.SMTP_PASS);
    assert.equal(message.to, to);
    assert.equal(message.messageId, "<receipt-" + order + "@example.invalid>");
    assert.match(message.text, /paiement de 12,34 CAD/);
    assert.match(message.text, /payment of 12.34 CAD/);
    assert.match(message.text, /pago de 12.34 CAD/);
    assert.doesNotMatch(message.text, /private-fixture|pi_local|token|@/);
    assert.equal(f.calls[1].args._state, "sent");
  });
}
test("disabled, unsafe port, missing credentials or invalid sender stop before claiming", async () => {
  for (const change of [
    { ORDER_RECEIPTS_SMTP_ENABLED: "false" },
    { SMTP_PORT: "25" },
    { SMTP_PASS: "" },
    { SMTP_FROM: "x@y.invalid\nbcc: z@y.invalid" },
  ]) {
    const f = fixture();
    await assert.rejects(f.run(change), /configuration/);
    assert.equal(f.calls.length, 0);
    assert.equal(f.messages.length, 0);
  }
});
test("no multi-recipient, injected or synthetic identity address", async () => {
  for (const recipient of [
    null,
    "a@auth.1lv.ca",
    "a@b.ca,c@d.ca",
    "a@b.ca\r\nBcc: x@example.invalid",
  ]) {
    const f = fixture({ recipient });
    await assert.rejects(f.run(), /retryable/);
    assert.equal(f.messages.length, 0);
  }
});
test("replay cannot resend accepted, ineligible or unresolved dispatches", async () => {
  for (const state of ["sending", "sent", "ineligible", "uncertain"]) {
    const f = fixture({ state });
    if (state === "sending" || state === "uncertain") await assert.rejects(f.run(), /review/);
    else await f.run();
    assert.equal(f.messages.length, 0);
    assert.equal(f.calls.length, 1);
  }
});
test("only confirmed rejections are retryable and errors omit provider detail", async () => {
  for (const fail of [{ code: "EAUTH" }, { responseCode: 451 }, { responseCode: 550 }]) {
    const f = fixture({ fail: { ...fail, message: "private-fixture" } });
    await assert.rejects(f.run(), { message: "Order receipt retryable" });
    assert.equal(f.calls[1].args._state, "retryable");
  }
  const f = fixture({ reply: { accepted: [], rejected: [to] } });
  await assert.rejects(f.run(), /retryable/);
});
test("timeout after DATA or empty acknowledgement goes to manual review", async () => {
  for (const fault of [
    { fail: { code: "ETIMEDOUT", command: "DATA" } },
    { reply: { accepted: [], rejected: [] } },
  ]) {
    const f = fixture(fault);
    await assert.rejects(f.run(), /uncertain/);
    assert.equal(f.calls[1].args._state, "uncertain");
  }
});
test("no second delivery on a lost database acknowledgement", async () => {
  const f = fixture({ save: false });
  await assert.rejects(f.run(), /acknowledgement incomplete/);
  assert.equal(f.messages.length, 1);
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[1].args._state, "sent");
});

test("readiness checks SMTP locally and never attempts a delivery", () => {
  const f = fixture();
  assert.equal(f.ready(env), true);
  for (const key of Object.keys(env)) {
    assert.equal(f.ready({ ...env, [key]: "" }), false);
  }
  assert.equal(f.ready({ ...env, SMTP_PORT: "25" }), false);
  assert.equal(f.calls.length, 0);
  assert.equal(f.messages.length, 0);
});

test("both new and replacement intents use only the SMTP channel", () => {
  const source = readFileSync(new URL("../src/lib/stripe.functions.ts", import.meta.url), "utf8");
  assert.equal(source.split('"metadata[receipt_channel]": "1lv_smtp_v1"').length - 1, 2);
  assert.doesNotMatch(source, /receipt_email|metadata\[customer_email\]/);
});
