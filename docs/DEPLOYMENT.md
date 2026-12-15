# 1LV.CA — DEPLOYMENT PLAYBOOK

## 2026-12-15 — Promotion usage and production checks

Review the forward migration `20261215073000_promotion_customer_history.sql` after the receipt migration. The promotion predicate must match exactly once. Stop on drift. Compare the real ledger, the isolated restore and existing promotion limits before approved rollout. Revert application and schema together using the verified compatible backup.

## 2026-12-12 — Search and runtime readiness

Use the [Coolify checklist](LIVE_CERTIFICATION_1LV.md) for the deployment. The standard HTTPS port is required for the dedicated Supabase endpoint. The internal Node port remains a separate setting. Verify that the schema RPC returns the expected scalar text, without conversion.

Use Node 22 with the compiled server on loopback and its port in PORT. Run `node scripts/runtime-journeys-tests.mjs` before and after pruning dependencies. The test never follows an external redirect. Keep the isolated two-tab guest cart test enabled. It requires no account or external service.

## 2026-12-12 — Release revision and Coolify routing

Follow the [Coolify routing and LIVE runbook](LIVE_CERTIFICATION_1LV.md). Ship REVISION next to server.cjs with the actual checkout SHA. For linked releases verify CURRENT and the linked archive. Point both routes at the Node service and verify the public JSON against the published SHA after authorized activation.

## 2026-12-12 — LIVE certification recheck

Use the [LIVE certification checklist](LIVE_CERTIFICATION_1LV.md) for the ordered gates, exact readiness contract and rollback evidence. Confirm the Coolify auto-deploy path before authorizing any merge.

## 2026-12-12 UTC — PR #13

The public settings RPC must return exactly one valid threshold, shipping fee and guest policy. Check free, paid and unavailable shipping states and confirm the order amount matches the server calculation before release.

Do not activate before Matt approves. The app still uses the dedicated 1LV Supabase API and Auth contract. A private PostgreSQL instance by itself does not provide that contract. Reconcile grants, identity, storage, RPCs and the migration ledger on the approved target after verifying restoration. The expected schema marker is `20261215073000`. New migrations end in `040500` (checkout and cart), `041000` (saved addresses), `041500` (receipts) and `073000` (promotion usage). Stop on source drift. Do not grant the retired bulk inventory function.

Keep `TAKATAK_DRAIN_CRON_SECRET` synchronized between the protected Actions secret and the server. Set server-only `ORDER_RECEIPTS_SMTP_ENABLED=true`, `SMTP_HOST`, `SMTP_PORT` (587 with required STARTTLS or 465 with TLS), `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM` (one bare mailbox) in the approved runtime. The readiness check validates configuration without connecting. CI uses non-routable fixtures. Ensure automatic provider receipts will not duplicate app receipts before acceptance.

For an uncertain SMTP outcome or a stuck sending claim, reconcile the provider log and deterministic Message-ID with the order before any authorized manual intervention. Never replay a delivery blindly. Successful SMTP acceptance is not mailbox proof. Check the release SHA, signed webhook retries, database role and two-account behavior after approval. Keep the MochaHost rollback copy intact. See [draft PR #13](https://github.com/takatakca/1lv-marketplace-hub/pull/13) for results.

## 2026-12-10 — PR #13

Coolify VPS2 and the protected 1LV database remain the release targets described below. The Supabase connector again denied access to the dedicated source project. Keep the rollback copy and verify the full JSON health contract against the current main SHA before certifying production. A December 6 probe received HTTP 200 with a non-JSON body. The latest read-only probe and exact-head CI results are recorded on PR #13. No production migration or payment was performed in this work. [PR receipts](https://github.com/takatakca/1lv-marketplace-hub/pull/13).

## 2026-12-05 — verified source receipt

Published source: `5644259f795dfa13cc7659d929cfa9362a16bc9f`, [draft PR #13](https://github.com/takatakca/1lv-marketplace-hub/pull/13). Both [47546292088](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/47546292088) and [47546292139](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/47546292139) succeeded at that source SHA. Full runtime and pruned-dependency smoke passed; isolated database replay, function lint, **11 pgTAP files / 434 tests** and real local TAKATAK Auth/JWT/RLS passed. Runtime audit reported 0 vulnerabilities.

Production remains blocked: both connector and connected-browser checks deny access to the dedicated 1LV project. No live migration, payment acceptance or deployment occurred. Keep PR #13 draft until the correct project's backup/history, live identity/RLS, signed Stripe flows, JSON health and rollback are verified. Do not redo the recovered code or mistake a source merge for production acceptance.

This documentation-only follow-up names the verified code SHA above; read PR #13 for the current documentation head and its own CI. The signed AFTER receipt is [comment 7441981392](https://github.com/takatakca/1lv-marketplace-hub/pull/13#issuecomment-7441981392). Older sections below are historical.

Signature: Codex — ChatGPT Work.


## 2026-12-05 — current deployment evidence

GitHub run43641413570 on main1527406 completed packaging; SSH, upload, activation and production health steps were skipped. It does not prove a deployed release. Dedicated 1LV Supabase access remains denied. The recovery branch is for source/CI consolidation; do not activate its financial runtime until exact-project backup/history/migrations, real JWT/RLS, signed Stripe test flows, JSON health and rollback are verified.

Use Node22 and npm ci with package-lock.json. The stale Bun lock selected a different dependency graph and is removed. Vite preview binds to loopback for local prerender; the production server bind is unchanged. See [RECOVERY_20261205.md](RECOVERY_20261205.md) for fresh evidence.

Signed: Codex — ChatGPT Work.


**2026-10-16 new release requirement:** schema must include migration `20261016191000_idempotent_guest_cart_merge.sql` before the new account-cart client can ship. Review and test its journal permissions, revoked legacy RPC, account-scoped replay and requests with an altered payload on isolated database. Do not run against any other TAKATAK Supabase project.


**Current state: not deployed from stacked PR #8/#12.** Do not equate a green PR workflow with live release.

## Identified environment — reconciled with the current Drive hosting record (2026-12-06)

- Production website: https://1lv.ca
- **Current host recorded in Drive:** Coolify VPS2 (209.145.49.63), 1LV application; auto-deploy from `main`. The Drive main file last recorded all listed sites returning HTTPS 200 on 2026-11-04; this is historical evidence, not a live check for 2026-12-06.
- **MochaHost bolonca `1lv_node`:** rollback copy only. Drive owner action O-16 says not to stop the old copy without owner approval. Keep it intact; do not deploy new releases to it.
- `.github/workflows/deploy.yml` contains a legacy MochaHost SSH path. It is now fail-closed unless the owner explicitly sets `PRODUCTION_HOST_TARGET=mochahost`; this prevents a main push from accidentally replacing the rollback copy. It is not the Coolify deployment mechanism.
- Coolify auto-deploy from `main` is the documented release path. The previous Coolify API token was rotated; direct agent restart/redeploy requires a new short-lived owner-provided token (Drive O-19). Do not invent or reuse old tokens.
- `.github/workflows/production-live-health.yml` performs read-only live checks of the public site and `/api/public/health`, including exact current-main revision and database readiness.
- Production DB workflow: `.github/workflows/migrate-production-db.yml`. **Never substitute TAKATAK main or staging Supabase for the dedicated 1LV project.**
- Build on GitHub Actions with Node 22 and `npm ci`; do not compile on the Coolify VPS or legacy MochaHost rollback.

## Before activation

1. Confirm exact Supabase reference `odoybkshqszucvoxzjyz`, backup/restore, pending migration list, full local replay, Security Advisor, correct TAKATAK authorized JWT/RLS, service grants and no cross-vendor visibility.
2. Run `npm ci`, `npm audit --omit=dev --audit-level=high`, lint, `npm run build`, `npx tsc --noEmit`, database tests, compiled Node smoke/API tests; resolve runtime vulnerabilities.
3. Ensure backend uses full TanStack Start bundle rather than static `main` server. Check schema marker `20261003064500` or newer with `node scripts/check-schema-marker.mjs`.
4. Configure protected server environment through deployment secret store: `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `CHECKOUT_GUEST_TOKEN_SECRET`, `TAKATAK_1LV_API_KEY`, scheduler secrets and required runtime values. Frontend uses only publishable keys. Never commit any secret or token.
5. Test Stripe in test mode: verified paid result, failed/cancelled payment, signed/invalid webhook, duplicate events, inventory expiry, refund and payout ledger behavior. Keep rollback artifacts ready.

## Post-deploy proof

Read the GitHub Actions run and its `GITHUB_SHA`, then verify HTTPS `https://1lv.ca/api/public/health` returns 200, `ok: true`, `runtime: "tanstack-start"`, `database: "ready"`, `revision` equal to that **exact** deployed commit. Do not enable `HEALTH_SKIP_DATABASE_CHECK` in production. Verify authorized storefront, cart, backend and order flows. If verification fails, rollback to a compatible release and investigate database compatibility separately.

## Known blocker

Prior live Supabase listing did not expose the 1LV project; no production migration, authenticated live payment test, or MochaHost deployment was performed in this handoff.

## Latest code-only validation — 2026-10-14

PR #12 commit `0edcc3a1c48982d8a55425feca42b5a1102ea83f` passed CI [38614892717](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/38614892717), including client guest order context and payment status regression tests. This does **not** validate a real hosted Stripe transaction or backend guest capability/RLS configuration. Deployment gates remain unchanged.

## 2026-10-16 isolated database evidence

PR #12 exact commit `39816dda18be1624dd8e1b05a2cc8f0201e71b47` passed both [Actions jobs in run 38953845179](https://github.com/takatakca/1lv-marketplace-hub/actions/runs/38953845179). Local Docker `supabase db start`, `supabase db reset --local --no-seed` and `supabase test db --local` successfully replayed new schema `20261016191000`; this does not replace a required production project backup, RLS JWT validation or signed Stripe payment test. The old direct browser `merge_guest_cart(jsonb)` invocation will be revoked by the new migration; only deploy the updated browser bundle after confirmed database migration.


## 2026-12-14 — Contrat de démarrage Node et provenance compilée

`npm ci` puis `npm run build` sur un checkout Git propre et autorisé avec Node 22. En CI, `GITHUB_SHA` doit être le HEAD réellement extrait; le build écrit `dist/REVISION` uniquement après réussite de Vite et vérification du checkout (seul l'arbre de routes généré peut changer pendant la compilation). Un build local sale reste utilisable sans estampille et n'est pas une preuve de production. Ne jamais compiler sur le VPS de production ni sur la copie de secours. Dans l'artefact conserver `dist/REVISION`, `dist/client`, `dist/server`, `server.cjs`, les manifests et les dépendances runtime figées; `npm start` lance `node server.cjs`, port interne 3000 par défaut. Les anciens marqueurs réguliers `CURRENT`/`REVISION` restent compatibles mais doivent être cohérents avec l'estampille compilée lorsqu'elle existe. Une variable de révision seule n'est pas une preuve (exception CI explicitement sans DB). L'application réelle Coolify et son mode de déploiement restent à identifier par Matt; ne pas activer ce candidat à l'aveugle.


## 2026-12-14 — Construction fraîche et preuve publique

Le build certifié part d'un répertoire `dist` frais, ignoré et non suivi; l'ancienne sortie ne peut masquer une compilation incomplète. Ne jamais exécuter cette construction sur un artefact actif en production. Les options Vite personnalisées relèvent de la commande de développement, pas d'une preuve de release. Après activation explicitement autorisée, exécuter la sonde publique: elle compare main avant/après et vérifie aussi le service exact, le document HTML/titre et le cache de la santé. Ne pas assimiler ce seul test à la certification complète.
