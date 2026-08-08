/*
# Extend company status values for client lifecycle

## 1. Modified table
- `companies.status`: preserve existing prospect, qualified, client, partner, inactive values and add onboarding, active, paused, and churned.

## 2. Security
- No RLS changes.
- No rows are removed or rewritten.

## 3. Notes
- Companies remains the canonical business/client entity.
- This supports the Clients module without creating a duplicate clients table.
*/

ALTER TABLE companies DROP CONSTRAINT IF EXISTS companies_status_check;
ALTER TABLE companies ADD CONSTRAINT companies_status_check
  CHECK (status IN ('prospect','qualified','client','partner','onboarding','active','paused','inactive','churned'));
