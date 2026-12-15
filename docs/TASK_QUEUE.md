# 1LV.CA — TASK QUEUE

## 2026-12-15 — Promotion usage and production checks

Check the isolated pgTAP checkout tests and both runtime builds. Obtain read-only evidence for the 1lv.ca application, active image, port, ingress, source services and migration ledger. Match an isolated restore to the rollback plan. Keep deployment, scheduled writes and live acceptance on hold.

## 2026-12-12 — Search and runtime readiness

After an authorized publication, verify typed searches from the search bar in French, English and Spanish, including accents and price filters. Verify the dedicated database origin, scalar schema marker, merchant isolation and the remaining [LIVE checks](LIVE_CERTIFICATION_1LV.md).

Keep the 21 local journeys green before and after pruning. Repeat the searches against the real catalogue only after an authorized deployment. Check the guest cart in two tabs during authorized acceptance and confirm both views converge without replaying a write.

## 2026-12-12 — Release revision and Coolify routing

After the target and the data services are confirmed, follow the [release runbook](LIVE_CERTIFICATION_1LV.md). Match the active process to the artifact and published main commit, then certify tenant isolation, transactions, receipts, maintenance and rollback.

## 2026-12-12 — LIVE certification recheck

Complete only the remaining authorized actions in the [LIVE certification checklist](LIVE_CERTIFICATION_1LV.md). Source access and the approved target are the next operator dependencies.

## 2026-12-12 UTC — PR #13

Local accessibility checks on the six rendered cart and checkout views found no automated violations in the rules tested. Color contrast, layout, touch, assistive navigation and the live delivery flow still require verification. Keep the release gates below.

Prepared on [draft PR #13](https://github.com/takatakca/1lv-marketplace-hub/pull/13) for isolated acceptance. P1 addresses and paid cart reconciliation now have database, client and regression coverage. Confirm real account isolation and guest return after an approved release. Test multilingual interactions on a phone, including assistive navigation and account switching. Browser tab access was excluded from this session.

Matt controls access to the exact source, a verified backup and restore, target confirmation for private PostgreSQL on Coolify, protected secrets, authorization for live payment and mail acceptance, merge and deployment. Preserve the rollback host. Validate a signed payment through inventory, receipt and refund, then verify the drain, tenant isolation, exact public JSON revision, database readiness and rollback. Older stacked-branch priorities below are historical.

## 2026-12-10 — PR #13

Check the full PR CI and the read-only public health result in the latest PR receipt. Resume production acceptance with the dedicated source database, verified backup/restore and migration history, authorized PostgreSQL target on Coolify, TAKATAK JWT/RLS, signed Stripe events, SMTP receipts and rollback. Subsequent address storage and paid-line cleanup require verified account and payment attribution. Browser cart checks now cover concurrent merges, concurrent additions, changed identity and interrupted recovery. [PR receipts](https://github.com/takatakca/1lv-marketplace-hub/pull/13).

## 2026-12-05 — verified source receipt

Published source: `5644259f795dfa13cc7659d929cfa9362a16bc9f`, [draft PR #13](https://github.com/takatakca/1lv-marketplace-hub/pull/13). Both [47546292088](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/47546292088) and [47546292139](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/47546292139) succeeded at that source SHA. Full runtime and pruned-dependency smoke passed; isolated database replay, function lint, **11 pgTAP files / 434 tests** and real local TAKATAK Auth/JWT/RLS passed. Runtime audit reported 0 vulnerabilities.

Production remains blocked: both connector and connected-browser checks deny access to the dedicated 1LV project. No live migration, payment acceptance or deployment occurred. Keep PR #13 draft until the correct project's backup/history, live identity/RLS, signed Stripe flows, JSON health and rollback are verified. Do not redo the recovered code or mistake a source merge for production acceptance.

This documentation-only follow-up names the verified code SHA above; read PR #13 for the current documentation head and its own CI. The signed AFTER receipt is [comment 7441981392](https://github.com/takatakca/1lv-marketplace-hub/pull/13#issuecomment-7441981392). Older sections below are historical.

Signature: Codex — ChatGPT Work.


## 2026-12-05 — current queue

1. Complete and publish the main/#8/#12 consolidation, current security fixes, URL parser regressions and schema guard repair on `recovery/marketplace-consolidation-20261205`.
2. Require frozen Node22 install, runtime audit, full lint/build/typecheck, server smoke, isolated migration replay/pgTAP and real local TAKATAK JWT/RLS at the resulting SHA.
3. Obtain working access to the dedicated 1LV database, inspect its actual backup/history, and complete live identity/payment/runtime acceptance before production activation. Never substitute another project's database.
4. Continue the existing multi-tab cart and shipping-profile backlog after the current recovery is verified.

Current receipt: [RECOVERY_20261205.md](RECOVERY_20261205.md). Signed: Codex — ChatGPT Work.


**Verified code checkpoint 2026-10-16:** 39816dda18be1624dd8e1b05a2cc8f0201e71b47 (CI 38953845179 SUCCESS: 2 jobs, local migration replay and pgTAP). Production remains blocked; next tasks are runtime dependency audit, multi-tab merge concurrency QA, real 1LV database/Stripe acceptance and MochaHost release verification.

**2026-10-16 checkpoint:** PR #12 includes in-progress idempotent account-guest cart merge implementation; code CI and database replay must be verified at its exact new SHA. Production Supabase still unavailable; do not apply live migration.


**UI reliability code complete and CI green (not deployed):** commit `6a12e57` addresses truthful read failures across orders/wishlist/admin; [run 38615696004](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/38615696004). Next executable tasks prioritize server-idempotent guest cart merge and authorized addresses once isolated 1LV DB testing is available. Continue resolving runtime security findings and the production full-stack gate.


**New completed-in-code checkpoint:** guest order lookup and payment-status UX `0edcc3a`; CI SUCCESS run 38614892717. Browser/RLS/Stripe integration and production release still pending. Next safe backend priorities: idempotent guest merge and tenant-isolated shipping addresses under authorized Supabase project with tests.


**Code milestone:** `ba1702564d4af19e332f5b27b06c07a3af1c1a67` adds 11 payment-status regression cases and honest paid/pending/failed/refunded/unknown UX. Await exact-head CI before marking this item complete; database and production acceptance remain blocked.


Reviewed 2026-10-14. Ordered by release risk; update status only with verifiable evidence.

| Priority | Status | Work / acceptance |
| --- | --- | --- |
| P0 | IN PROGRESS — PR #12 | Correct checkout payment statuses, retry/error states and guest/account cart edges; exact-head build, lint, TypeScript and targeted regressions green. |
| P0 | BLOCKED — access | Verify ownership and access to 1LV Supabase `odoybkshqszucvoxzjyz`. Confirm backup and migration history before production changes; never use another TAKATAK database in its place. |
| P0 | BLOCKED — PR #8 | Replay complete migrations on an isolated database and verify TAKATAK JWT/RLS, public grants, cross-customer/vendor isolation, checkout idempotency, refunds, inventory and signed webhooks. |
| P0 | BLOCKED — production | Verify complete TanStack Start Node runtime on MochaHost, secrets, health SHA, security audit and rollback before merging PR #8/#12. |
| P1 | OPEN — #6/#10 | Remediate high-risk runtime npm vulnerabilities without forced breaking upgrades; validate shipped dependency tree. |
| P1 | OPEN — PR #11 | Integrate npm dependency lockfile fix safely with stacked work after release gates. |
| P1 | OPEN — PR #9 | Remove authenticated demo fallback and verify truthful empty states. |
| P1 | CODE CI COMPLETE / BROWSER QA PENDING | Server-idempotent guest merge under lost responses; local pgTAP + model tests pass. Still validate concurrent-tab races, live 1LV auth and production migration. |
| P1 | TO DO | Save shipping addresses linked to authorized identity only; protected DB schema/API, account/checkout UI and RLS tests. |
| P1 | TO DO | On verified paid checkout, reconcile only the purchased cart lines, preserving later additions from other tabs. |
| P1 | BLOCKED — QA | Real test-mode checkout, refunds, webhook replay, auth/session changes and vendor visibility acceptance matrix. |
| P2 | TO DO | Canadian French, responsive UX, accessibility, performance, monitoring and operational playbooks. |

**Next executable step:** read PR #12 head and its CI logs, finish an independent checkout/cart reliability fix, push to the same stacked branch, update the handoff. Avoid unsafe main deployment until gates clear.
