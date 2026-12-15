# 1LV.CA — ARCHITECTURE DECISIONS

## 2026-12-15 — Promotion usage and production checks

Per-customer promotion limits use the existing checkout email normalization and account ID, as first-order promotions do. A matching redemption counts once even when both fields agree. This affects discount eligibility only. No customer records are linked. The runtime no longer installs the unused MySQL and SQLite drivers. The Vite configuration still imports the Lovable build plugin.

## 2026-12-12 — Search and runtime readiness

Search intent normalizes composed and decomposed accents to NFC and matches category hints as complete Unicode words. The schema RPC returns SQL text. Only the exact expected string from the dedicated HTTPS origin can establish database readiness. A numeric or wrapped marker cannot establish readiness.

The local route gate checks HTML, cache policy on private pages, and the search redirect with its filters. A redirect or plain text with a successful curl exit previously passed. Concurrent guest writes must return consecutive quantities under the lock. The test separately waits for the same revision to appear in both tabs.

## 2026-12-12 — Release revision and Coolify routing

Resolve the distribution directory once at startup. File markers override inherited release variables. Require agreement with the linked release directory and fail health on invalid or conflicting evidence. Keep the environment fallback for standalone builds without markers. See [release checks](LIVE_CERTIFICATION_1LV.md).

## 2026-12-12 — LIVE certification recheck

Do not equate a Coolify PostgreSQL endpoint with the current dedicated Supabase Auth, API and storage contract. The current host guards remain in effect while Matt confirms the target. See the [LIVE certification checklist](LIVE_CERTIFICATION_1LV.md).

## 2026-12-12 UTC — PR #13

A zero shipping fee or threshold is valid. Missing, malformed and failed settings responses do not authorize a guest checkout or provide a quote. The shopper can retry in the same form. An unavailable promotion list has its own error state.

Only a newly created order can bind a cart revision. Unchanged product, variant, quantity and revision must agree. Locks, missing proof, active guest merges and legacy rows favor keeping items. For guests the original checkout capability and exact paid order are required. A verified webhook transition with committed stock enables reconciliation. Refunded orders cannot be overwritten by a late success.

Address storage is opt-in with ten entries per authorized account, no order backfill and no browser copy. A mismatched expected account fails even with a valid new session. Product and search histories are off by default. The invitation offers no invented discount. The language preference, essential checkout and login storage are separate.

New payment intents carry a dedicated receipt marker without forwarding a receipt email to Stripe. Legacy intents remain untouched. SMTP acceptance, a clear rejection and an ambiguous response have separate outcomes. Unknown delivery outcomes cannot be retried automatically. The ledger stores no address or message body.

## 2026-12-10 — PR #13

Shared guest transfers and guest mutations use the same origin-wide Web Lock. The cart snapshot records the consumed merge ID with the remaining lines in a single storage write. An interrupted cleanup can therefore be retried safely. Legacy cart arrays remain readable. The transfer uses the session token belonging to the journal owner. A browser lacking Web Locks can browse an account cart, while transfer of an existing guest cart requires lock support. [PR receipts](https://github.com/takatakca/1lv-marketplace-hub/pull/13).

## 2026-12-05 — verified source receipt

Published source: `5644259f795dfa13cc7659d929cfa9362a16bc9f`, [draft PR #13](https://github.com/takatakca/1lv-marketplace-hub/pull/13). Both [47546292088](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/47546292088) and [47546292139](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/47546292139) succeeded at that source SHA. Full runtime and pruned-dependency smoke passed; isolated database replay, function lint, **11 pgTAP files / 434 tests** and real local TAKATAK Auth/JWT/RLS passed. Runtime audit reported 0 vulnerabilities.

Production remains blocked: both connector and connected-browser checks deny access to the dedicated 1LV project. No live migration, payment acceptance or deployment occurred. Keep PR #13 draft until the correct project's backup/history, live identity/RLS, signed Stripe flows, JSON health and rollback are verified. Do not redo the recovered code or mistake a source merge for production acceptance.

This documentation-only follow-up names the verified code SHA above; read PR #13 for the current documentation head and its own CI. The signed AFTER receipt is [comment 7441981392](https://github.com/takatakca/1lv-marketplace-hub/pull/13#issuecomment-7441981392). Older sections below are historical.

Signature: Codex — ChatGPT Work.


## 2026-12-05 — preserve advanced work and current main

- Recover #8/#12 in a new branch because #8 was closed without merging; preserve the November14 main fixes and both Git parent histories.
- Retain database-aggregated admin metrics, account-owned error/retry state, read-only historical vendor split audit, category editing/hierarchy and server-side lifecycle guards. Older overlapping changes must not replace those protections.
- Upgrade vulnerable dependencies within the existing framework constraints; retain pinned TanStackStart1.168.60/Vite7. Remove the Zod3-only adapter and use Zod4 Standard Schema with real-router URL regression tests. [TanStack documentation](https://tanstack.com/router/latest/docs/framework/react/guide/search-params), [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5).
- Use the existing dynamic latest-migration schema check instead of a stale duplicated schema literal; retain historical migration assertions and the deployment database test requirement.
- Node22/npm/package-lock is the validated install path; remove the conflicting stale Bun lock. Explicit loopback preview avoids workspace network-interface enumeration errors without changing the production listener.
- A successful packaging workflow with skipped deployment steps is not live acceptance.

Signed: Codex — ChatGPT Work.


Reviewed 2026-10-14. See `docs/TAKATAK_1LV_DATA_BOUNDARY.md` and `BRAND.md`.

### ADR-001: Split identity and commerce authority
GROUPE TAKATAK owns the master identity, OTP/auth, permissions and customer-company relationship authority. Independent 1LV owns marketplace catalog, orders, money, Stripe identifiers, refunds, invoicing and seller payouts. Do not expose another tenant's customer/commerce state or combine unrelated product dashboards.

### ADR-002: Trust the server, not browser state
Authoritative checkout, pricing, stock, taxes, promotions and payment status are determined by authenticated server/database functions. Browser cart prices and Stripe redirect parameters are informational only. Protect every customer/vendor operation by the proper identity and RLS.

### ADR-003: Payment UX remains honest
Only an order verified by the trusted backend with `payment_status = paid` may display "Payment received". Distinguish pending, failed, refunded, expired/cancelled and unknown. Never automatically retry/charge or discard the cart because a Stripe page closed.

### ADR-004: Deployment has a hard security gate
Stacked PR #8/#12 remain drafts until the precise 1LV production migrations, backups, real TAKATAK Auth/RLS tests, Stripe signed webhook QA, dependency audit, full-stack runtime and verified rollback exist. Never force-push, bypass approvals or publish unverified payments.

### ADR-005: Persistent handoff
Agents must keep `AGENTS.md`, `WORKLOG.md`, `docs/PROJECT_STATUS.md`, `docs/TASK_QUEUE.md`, `docs/AGENT_HANDOFF.md`, `docs/DEPLOYMENT.md` and this file synchronized. Historic `.agent/CONTINUATION.md` is retained and linked.

### ADR-006: Paid-cart cleanup must be targeted
Only after verified paid order attribution may the application clear exactly purchased lines still applicable, without deleting later changes from other tabs.

### ADR-007: No secrets or wrong DB
Secrets live in host/Actions secret stores; Supabase migration requires proof of right project, backup, SQL review, local verification and explicit authorized run. `scripts/check-schema-marker.mjs` keeps schema, health and release expectations aligned.

### ADR-008: Guest receipts survive payment capability cleanup

Upon verified `paid` or refunded terminal state, remove only the short-lived guest payment capability while retaining the unguessable guest order lookup checkout key in **sessionStorage** for that same browser session. The backend still verifies this key before exposing any order. Full deletion is a separate explicit operation. A guest order must never display fabricated shipping/tracking data if inaccessible.

### ADR-009: Guest-cart merge idempotency and fail-closed recovery (2026-10-16)

Use a per-account, per-merge UUID with a durable browser journal before issuing the 1LV authenticated RPC. Database `customer_cart_merge_attempts` records request payload and outcome in the same transaction as the cart addition and checks the immutable TAKATAK-authorized session. Legacy unaudited one-argument merge is no longer browser-callable; authenticated users can only call the new two-argument variant. Guest state is subtracted only after the RPC result is acknowledged, preserving later additions. Fail closed when the browser journal cannot be recovered or belongs to another account. Cross-tab initialization races and live environment acceptance remain open.
