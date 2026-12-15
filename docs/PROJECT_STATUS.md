# 1LV.CA — PROJECT STATUS

## 2026-12-15 — Promotion usage and production checks

The [public check](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/49279428722/job/152344476170) returned identical HTML for the home page and health endpoint at 07:20:48 UTC. Neither the live revision nor database readiness is proven. The isolated PostgreSQL promotion test reproduced the guest-to-account discrepancy before the change and passed ten calls afterwards.

## 2026-12-12 — Search and runtime readiness

The PR now preserves accents in typed search terms and rejects incorrectly typed schema responses or a nonstandard database API port. See the [PR receipts](https://github.com/takatakca/1lv-marketplace-hub/pull/13) for verification against the candidate. No publication or new public probe during this change.

PR #13 adds checks on both dependency sets for 21 HTML routes and three filtered searches. Results are local to the test environment. The isolated guest cart test distinguishes a lost write from a delayed view in the other tab.

## 2026-12-12 — Release revision and Coolify routing

PR #13 now checks both release files at startup. LIVE remains unverified. No public probe was repeated during this change. See the [release runbook](LIVE_CERTIFICATION_1LV.md) and the latest PR receipt for test results.

## 2026-12-12 — LIVE certification recheck

The latest recheck and production gates are in the [LIVE certification checklist](LIVE_CERTIFICATION_1LV.md). PR #13 remains conflict-free. The public health URL still returns HTML, so production is not certified.

## 2026-12-12 UTC — PR #13

The [full CI](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/48933681030) and [build validation](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/48933681031) passed at bd5aba9, including 537 SQL assertions and two authorized local JWTs. The follow-up removes unverified delivery rates and distinguishes failed promotion lookups from empty results. The latest PR comment tracks the final commit.

Draft source now covers revision-safe paid cart cleanup, saved Canadian addresses, the service-role checkout correction, tax on delivery, SMTP receipt claims and trilingual shopping essentials. The receipt adapter and signed event tests are offline. Local tests use fixtures. See the latest [PR #13 check results](https://github.com/takatakca/1lv-marketplace-hub/pull/13) for the final commit and hosted runs.

Production is unverified. [Public probe](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/47671544041/job/150497135769) returned the storefront HTML for the health URL at 04:43 UTC. [Scheduled drain](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/48922292711) stopped at the missing repository secret. Dedicated project access is still denied. Drive notes are writable again.

## 2026-12-10 — PR #13

The 10 December source investigation reproduced the obsolete demo assertion, the 33/34 pgTAP plan and the missing public category in the isolated fixture. The corrections retain the original publication, role and development-only restrictions. Local regression checks and the Chromium two-tab cart scenarios pass. The deployment, live data and payment acceptance remain open. [PR receipts](https://github.com/takatakca/1lv-marketplace-hub/pull/13).

## 2026-12-05 — verified source receipt

Published source: `5644259f795dfa13cc7659d929cfa9362a16bc9f`, [draft PR #13](https://github.com/takatakca/1lv-marketplace-hub/pull/13). Both [47546292088](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/47546292088) and [47546292139](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/47546292139) succeeded at that source SHA. Full runtime and pruned-dependency smoke passed; isolated database replay, function lint, **11 pgTAP files / 434 tests** and real local TAKATAK Auth/JWT/RLS passed. Runtime audit reported 0 vulnerabilities.

Production remains blocked: both connector and connected-browser checks deny access to the dedicated 1LV project. No live migration, payment acceptance or deployment occurred. Keep PR #13 draft until the correct project's backup/history, live identity/RLS, signed Stripe flows, JSON health and rollback are verified. Do not redo the recovered code or mistake a source merge for production acceptance.

This documentation-only follow-up names the verified code SHA above; read PR #13 for the current documentation head and its own CI. The signed AFTER receipt is [comment 7441981392](https://github.com/takatakca/1lv-marketplace-hub/pull/13#issuecomment-7441981392). Older sections below are historical.

Signature: Codex — ChatGPT Work.


## 2026-12-05 — consolidation, not a production release

The advanced #8/#12 implementation is preserved on a recovery branch and reconciled with main1527406. Production readiness remains unproven: dedicated Supabase access is denied, the latest main deploy workflow skipped remote publishing, and live financial/auth acceptance is pending. Fresh source validation and exact published commit results are tracked in [RECOVERY_20261205.md](RECOVERY_20261205.md). Older green checks below certify only their named historical commits.

Signed: Codex — ChatGPT Work.


**2026-10-16 last full CI:** [38953845179 SUCCESS](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/38953845179), code SHA `39816dda18be1624dd8e1b05a2cc8f0201e71b47`, including an isolated replay of all migrations and pgTAP. The guest cart merge journal is implemented only in PR #12; live database, Stripe and release not certified.

**New verified checkpoint:** commit `6a12e57a3edca4bde0b1eef6e84da42b420e936f`, [CI 38615696004 SUCCESS](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/38615696004). Order history, wishlist and admin data loading now fail visibly rather than impersonating empty datasets; still only in draft PR #12.


**Latest verified 2026-10-14:** `0edcc3a1c48982d8a55425feca42b5a1102ea83f`, CI [38614892717 SUCCESS](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/38614892717). Guest order receipt/retry continuity, honest no-tracking empty state, and partial-refund status added. This code is still only on draft PR #12; no production migration/deploy proven.


**2026-10-14 new commits:** `89610f0` creates the agent-standard documentation (**CI success 38613657563**); `ba17025` implements defensive payment status rendering/tests (CI 38613941139 pending at last check). They are on PR #12 only; not live.


Reviewed 2026-10-14. **Advanced code, NOT certified or deployed as a complete production system.**

- Repository: https://github.com/takatakca/1lv-marketplace-hub
- Publication branch: `main`, observed SHA `b73b37343b339138617e92654265f76375161427`.
- Active stacked branch: `upgrade/account-cart-ui-20261014` / [PR #12](https://github.com/takatakca/1lv-marketplace-hub/pull/12), based on `upgrade/persistent-commerce-settings` / PR #8.
- Last CI-certified commit before this documentation: `0880c42d57e200d620fceb301cfdeba87aabf3b2`, [successful action](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/38609556895).
- Current exact branch SHA must be taken from `git rev-parse HEAD` or PR #12 after each new commit. Do not treat the SHA above as the latest after subsequent changes.

## Features already in the stacked code

TanStack Start/React storefront, Canadian checkout calculations, server-authoritative price/stock/discount order creation, Stripe authorization/refunds, multivendor products/SKUs/search/reviews, parcel shipments and returns, seller analytics, promotions, saved lists, TAKATAK-authorized account carts and guest-cart merge. Most advanced functions rely on migrations not yet applied to the 1LV production database.

## Non-negotiable release blockers

1. Supabase expected project `odoybkshqszucvoxzjyz` was not accessible to the connected Supabase credential during prior verification. **No migration or live RLS test completed.**
2. PR #8 says **DO NOT MERGE**; PR #12 depends on it. `main` currently uses a static-only Node entrypoint, not the full hardened TanStack backend.
3. Resolve dependency vulnerability issue #6/PR #10 and `npm ci` lock drift PR #11; examine shipped runtime tree.
4. Configure necessary server-only Stripe, Supabase and TAKATAK secrets in secure deployment settings; verify payment/webhook/account permissions against authorized targets.
5. Verify the actual version on MochaHost via production `/api/public/health`, expected revision SHA and database version; have a reversible deployment/rollback.

See `docs/TASK_QUEUE.md`, `docs/DEPLOYMENT.md`, `docs/AGENT_HANDOFF.md`.
