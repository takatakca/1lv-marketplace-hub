import { createTransport } from "nodemailer";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type Claim = { state?: string; claim_id?: string; email?: string; order_number?: string };
type Outcome = "sent" | "retryable" | "uncertain";

function mailbox(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    /^[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value) &&
    !/@auth\.1lv\.ca$/i.test(value)
  );
}

function options(env: NodeJS.ProcessEnv) {
  const host = env.SMTP_HOST?.trim();
  const port = Number(env.SMTP_PORT);
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS;
  const from = env.SMTP_FROM?.trim();
  if (
    env.ORDER_RECEIPTS_SMTP_ENABLED !== "true" ||
    !host ||
    !user ||
    !pass ||
    ![465, 587].includes(port) ||
    !mailbox(from)
  ) {
    throw new Error("Order receipt SMTP configuration unavailable");
  }
  return {
    from,
    transport: {
      host,
      port,
      secure: port === 465,
      requireTLS: true,
      tls: { minVersion: "TLSv1.2" as const },
      auth: { user, pass },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
      disableFileAccess: true,
      disableUrlAccess: true,
    },
  };
}

// Configuration-only probe. No DNS, authentication or SMTP connection.
export function receiptSmtpReady(env = process.env) {
  try {
    options(env);
    return true;
  } catch {
    return false;
  }
}

type Message = { from: string; to: string; messageId: string; subject: string; text: string };

async function send(settings: ReturnType<typeof options>["transport"], message: Message) {
  return createTransport(settings).sendMail(message);
}

// Stripe may retry after an HTTP timeout or a failed event-log write.
// The database claims a receipt once per order, even across distinct events.
export async function deliverOrderReceipt(
  db: SupabaseClient<Database>,
  orderId: string,
  intent: string,
  cents: number,
  currency: string,
  env = process.env,
  transmit: (
    settings: ReturnType<typeof options>["transport"],
    message: Message,
  ) => Promise<{ accepted: string[]; rejected: string[] }> = send,
) {
  if (!Number.isSafeInteger(cents) || cents < 1 || !/^[a-z]{3}$/i.test(currency)) {
    throw new Error("Invalid receipt amount");
  }
  const { from, transport } = options(env);
  const { data, error } = await db.rpc(
    "claim_order_receipt" as never,
    {
      _order_id: orderId,
      _intent_id: intent,
      _cents: cents,
      _currency: currency,
    } as never,
  );
  const claim = data as Claim | null;
  if (error || !claim) throw new Error("Receipt claim failed");
  if (claim.state === "sent" || claim.state === "ineligible") return;
  if (claim.state !== "claimed" || !claim.claim_id) {
    throw new Error("Receipt requires delivery review");
  }

  let state: Outcome = "retryable";
  if (mailbox(claim.email) && /^1LV-[0-9A-Z-]+$/i.test(claim.order_number ?? "")) {
    const amount = (cents / 100).toFixed(2) + " " + currency.toUpperCase();
    const number = claim.order_number;
    try {
      const result = await transmit(transport, {
        from,
        to: claim.email,
        messageId: "<receipt-" + orderId + "@" + from.split("@")[1] + ">",
        subject: "1LV.CA | " + number + " | Reçu · Receipt · Recibo",
        text: [
          "Nous avons reçu votre paiement de " +
            amount.replace(".", ",") +
            " pour la commande " +
            number +
            ".",
          "We received your payment of " + amount + " for order " + number + ".",
          "Recibimos su pago de " + amount + " por el pedido " + number + ".",
        ].join("\n\n"),
      });
      state =
        result.accepted.length === 1 && !result.rejected.length
          ? "sent"
          : !result.accepted.length && result.rejected.length
            ? "retryable"
            : "uncertain";
    } catch (cause) {
      // Never log raw provider errors. They can contain credentials and addresses.
      const err = cause as { code?: string; responseCode?: number } | null;
      const reply = err?.responseCode ?? 0;
      state =
        (reply >= 400 && reply < 600) ||
        ["EAUTH", "EENVELOPE", "EDNS", "ECONNECTION", "ETLS"].includes(err?.code ?? "")
          ? "retryable"
          : "uncertain";
    }
  }
  const { data: saved, error: saveError } = await db.rpc(
    "finish_order_receipt" as never,
    {
      _order_id: orderId,
      _claim_id: claim.claim_id,
      _state: state,
    } as never,
  );
  if (saveError || saved !== true) throw new Error("Receipt acknowledgement incomplete");
  if (state !== "sent") throw new Error("Order receipt " + state);
}
