# Jasmean OS V1 — Build State

Status as of 2026-08-08. This file is a resumption checkpoint, not documentation — see the
final chat report for the full completion summary.

## Completed
- Phase 0: full architectural inventory (routes, schema, RBAC, worker contract)
- Phase 1: core RBAC hardening (`is_org_member`/`has_org_role`/`can_write_*` helpers,
  role-aware RLS across CRM/Delivery/Prospecting, fixed project_manager delete mismatch,
  frontend route guarding via `PermissionRoute`, sidebar permission filtering)
- Phase 2: Clients extension (account_manager_id, lifecycle dates, billing metadata)
- Phase 3: Delivery — pre-existing implementation kept, minimal additions only
- Phase 4-5: Finance (quotes/invoices/payments/expenses/subscriptions, integer-cents
  money, safe numbering, quote→invoice snapshot conversion) + Pre-accounting estimate
- Phase 6: Team (members, role/status management, email-keyed invites — email delivery
  is an external dependency, documented, not faked)
- Phase 7: Campaigns (sequences, targets, suppression list — no bulk SMTP)
- Phase 8: Contracts
- Phase 9: Support (tickets + internal/client-visible messages)
- Phase 10: Client Portal — DATABASE FOUNDATION ONLY (client_portal_members, RLS,
  visibility columns). No separate portal-facing frontend route tree/auth flow yet —
  see final report.
- Phase 11: Intelligence (sales/delivery/finance/support metrics RPCs + pages)
- Phase 12: Notifications — generic producer + triggers for the events the brief named
- Phase 13: Settings (workspace/finance defaults, notification toggles, module links)
- Phase 14: Command palette extended (quotes, invoices, tickets)
- Phase 15: Dashboard upgraded with real finance/support data, permission-gated
- Phase 16: Audit logging generalized (`log_audit_event`) + targeted triggers
- Phase 17: RLS on every new table, no exceptions
- Phase 18-19: Indexes and safe numbering colocated with each table's migration
- Phase 22: Route-level lazy loading added
- Phase 23: `npm audit fix` (no --force) applied — 20 → 6 remaining advisories, all
  dev-toolchain-only requiring a Vite major bump, deliberately not forced
- Phase 25-27: Migrations 0025-0034 committed, MASTER_JASMEAN_OS_V1_2026_08_08.sql and
  VERIFY_JASMEAN_OS_V1_2026_08_08.sql generated
- Phase 29: build/typecheck/lint all pass
- Phase 31: preview running on 0.0.0.0:4173

## Known gaps (see final report §12)
- Client Portal has no dedicated frontend yet (DB foundation only)
- Team invite email delivery requires an email provider (not configured)
- No live Supabase connection was available/used this session — master SQL is derived
  from migration files only, per explicit instruction

## Architecture decisions worth remembering
- Money: integer `*_cents` everywhere in Finance, never numeric/float
- RBAC: `can_write_crm`/`can_write_delivery`/`can_write_finance` mirror
  `src/lib/permissions.ts` exactly — DB and frontend are now in agreement
- Portal isolation: every portal policy checks `is_portal_member(company_id)` directly,
  no shared "org-wide portal" shortcut
