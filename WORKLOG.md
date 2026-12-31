# Work log

- 2026-12-31 | KLEAN (Claude) | claude/deps-20261231 → PR | PR ouverte, non fusionnée | in-range npm audit fix (semver, ws, js-yaml and related) (verrous seulement) ; all validate-job steps run locally passed, 0 failed (node suites 17 + 10 + 13, plus 13 scripted suites); audit 0 | Fusion seulement avec accord explicite.

- 2026-12-15 | Codex | recovery/marketplace-consolidation-20261205 → PR #13 | PR #13 draft, LIVE blocked | Count guest discounts across sign-in, test stock rollback and omit unused SQL drivers | Verify CI on #14, confirm Coolify routing and isolated restore.

- 2026-12-14 | ChatGPT GPT-6 | recovery/marketplace-consolidation-20261205 → PR #13 | blocked: owner-only production access | Fresh GET probe at 08:29 HNE still returns identical storefront HTML at / and /api/public/health; outbox secret absent, inventory workflow absent from main, deploy.yml targets MochaHost while operations notes identify Coolify VPS2 | Owner to grant authorized read-only access to the actual Coolify app and dedicated Supabase DB, confirm deploy target and backup/restore; then request separate release authorization

- 2026-12-12 | Taktak | recovery/marketplace-consolidation-20261205 → PR #13 | PR #13, LIVE blocked | Verify concurrent guest additions at write time and after JSON storage in both tabs | See PR results before any activation

- 2026-12-12 | Taktak | recovery/marketplace-consolidation-20261205 → PR #13 | PR #13, LIVE blocked | Check HTML, search redirects and private page caching on both dependency sets | Verify CI and keep routing and publication gates in place

- 2026-12-12 | Taktak | recovery/marketplace-consolidation-20261205 → PR #13 | PR #13, LIVE blocked | Preserve accented search terms and require the exact schema response and API origin, 12 search and 13 health cases passed | Read the PR receipt before any authorized activation

- 2026-12-12 | Taktak | recovery/marketplace-consolidation-20261205 → PR #13 | PR #13, LIVE blocked | Prioritize deployment markers over stale environment values and reject conflicting releases, 22 startup tests passed | Verify PR results, confirm the Coolify target and follow the LIVE runbook

- 2026-12-12 | Taktak | recovery/marketplace-consolidation-20261205 → PR #13 | LIVE blocked | Confirmed VPS2 DNS and hardened the read-only JSON and revision probe | Keep main unchanged until the exact auto-deploy target and its runtime prerequisites are verified

- 2026-12-12 | Taktak | recovery/marketplace-consolidation-20261205 → PR #13 | ready for review, LIVE blocked | Verified CI and public HTML response. Coolify sign-in prevents confirming the exact auto-deploy target | Confirm the existing application and services before writing main. Follow the LIVE checklist

- 2026-12-12 | Codex | recovery/marketplace-consolidation-20261205 → PR #13 | PR #13 draft, LIVE blocked | Rechecked green CI, conflict-free candidate, and HTTP 200 HTML on the public health route | Follow the LIVE certification checklist. Matt controls source, target, approvals and production actions

- 2026-12-12 | Codex | recovery/marketplace-consolidation-20261205 → PR #13 | PR #13 draft | Withhold unverified delivery quotes, guest permission and promotion claims. bd5aba9 passed 537 SQL assertions and two local JWTs | Read PR #13 for final-head evidence. Production remains gated on Matt

- 2026-12-11 | Codex | recovery/marketplace-consolidation-20261205 → PR #13 | PR #13 draft | Repair service-role checkout, paid cart attribution, saved addresses, SMTP and trilingual shopping. Local signed-event and simulated SMTP tests passed | Verify latest Actions receipt. Matt controls target access, secrets, payment acceptance, merge and deployment

- 2026-12-11 | ChatGPT GPT-6 | recovery/marketplace-consolidation-20261205 → PR #13 | audit documented; PR head CI green; production blocked | Added `docs/ROTATION_SLOT_2_LIVE_AUDIT_20261211.md`; verified homepage title, PR checks and outbox workflow failure due missing `TAKATAK_DRAIN_CRON_SECRET`; Google Drive integration is disabled by admin | Owner to configure approved Actions secret, grant dedicated 1LV Supabase access, complete signed Stripe/Auth/RLS/rollback acceptance, and request admin enablement of Drive

Newest first. Format: `YYYY-MM-DD | agent | branch → PR | status | what | next step`

- 2026-12-10 | Codex | recovery/marketplace-consolidation-20261205 → PR #13 | PR #13; production blocked | Correct CI demo guard, saved-search plan/category and concurrent guest-cart transfer; local two-tab Chromium tests passed | See PR receipts for final CI and public health; dedicated database access, Coolify, SMTP and signed payment acceptance remain open

- 2026-12-06 | ChatGPT GPT-6 | recovery/marketplace-consolidation-20261205 → PR #13 | active | Benchmark eBay Canada; implement account-scoped saved searches and in-app new-product alerts; disable production demo fallbacks; verify public live health | Add code + pgTAP, run exact-head CI, update Drive/GitHub handoff; production DB/Coolify/Stripe remain owner-gated

- 2026-12-05 | Codex — ChatGPT Work | recovery/marketplace-consolidation-20261205 | PR #13; source CI verified; production blocked | Reconcile closed unmerged #8/#12 with main 1527406; retain account isolation, financial audit and database guards | Source 5644259: Actions 47546292088/47546292139 green, 434 pgTAP + JWT/RLS; next exact-project access and live acceptance

- 2026-10-16 | ChatGPT | upgrade/account-cart-ui-20261014 → PR #12 | PR #12 | Pin patched TanStack Start compatible with Vite7 and override affected source-map-js; trigger locked-build security remediation | Verify bot lockfile push and exact runtime audit, no production deploy


- 2026-10-16 | ChatGPT | upgrade/account-cart-ui-20261014 → PR #12 | PR #12 | Guest merge idempotency, historical SQL repair, TAKATAK grants, local DB replay and pgTAP VERIFIED SHA 39816dd CI 38953845179 | Add runtime audit, review browser races; DO NOT DEPLOY


- 2026-10-16 | ChatGPT | upgrade/account-cart-ui-20261014 → PR #12 | PR #12 | Add account-scoped durable merge key, SQL replay journal, safer guest delta and regression/DB checks | Verify exact-head Actions and local DB replay; do not apply remote migration


- 2026-10-14 | ChatGPT | upgrade/account-cart-ui-20261014 → PR #12 | PR #12 | Orders/wishlist/admin read failure UX and account isolation 6a12e57 PASSED CI 38615696004; handoff refreshed | Blocked from production by Supabase project access, migrations, Stripe and security/rollback


- 2026-10-14 | ChatGPT | upgrade/account-cart-ui-20261014 → PR #12 | PR #12 | Distinguish unavailable order/wishlist/admin data from genuinely empty datasets, with retry and identity isolation | Verify exact-head CI; no production release


- 2026-10-14 | ChatGPT | upgrade/account-cart-ui-20261014 → PR #12 | PR #12 | Guest receipt/token cleanup, real order detail, no fake tracking and partial refund code at 0edcc3a PASSED CI 38614892717 | DB project access, idempotent cart merge and live Stripe/RLS gates remain


- 2026-10-14 | ChatGPT | upgrade/account-cart-ui-20261014 → PR #12 | PR #12 | Retain guest lookup key after payment, remove fake tracking, support partial refunds and guest detail/retry | Check exact-head CI and authorizations before release
- 2026-10-14 | ChatGPT | upgrade/account-cart-ui-20261014 → PR #12 | PR #12 | Payment status handling + 11 regression cases pushed as ba17025; docs 89610f0 CI successful | Check run 38613941139, fix if red, no production merge


- 2026-10-14 | ChatGPT | upgrade/account-cart-ui-20261014 → PR #12 | PR #12 | Restore AGENTS/BRAND and establish five durable status/queue/deploy/decisions/handoff docs | Continue status UX code and verify exact-head CI
- 2026-10-14 | ChatGPT | upgrade/account-cart-ui-20261014 → PR #12 | PR #12 | Reconcile payment status after Stripe redirect with bounded polling and manual refresh | Verify exact-head CI; real webhook acceptance later
- 2026-10-14 | ChatGPT | upgrade/account-cart-ui-20261014 → PR #12 | PR #12 | Align schema version and add guard to CI/deploy/migration workflows | Verify exact-head CI, no live migration attempted
- 2026-10-14 | ChatGPT | upgrade/account-cart-ui-20261014 → PR #12 | PR #12 | Guard checkout on cart sync and stock; preserve cart across unpaid Stripe flows; show verified payment status | Verify exact-head CI; defer migrations and Stripe acceptance to authorized release
- 2026-10-08 | claude (owner setup) | default branch | done | Added work log rules on main | every agent follows AGENTS.md › Work log rule

- 2026-10-13 | ChatGPT (GitHub connector) | fix/main-dependency-lock-drift-20261013 → PR #11 | merged 2026-11-14 | Lock reproducibility and static-runtime recovery notes preserved from main | See current recovery handoff
