/*
# Clients extension (Jasmean OS — Phase 2)

Companies remains the single canonical client/business entity (no duplicate clients
table). This migration adds the columns the existing Client detail page's Overview/
Finance tabs need: an account manager distinct from the deal owner, lifecycle dates,
and basic billing metadata.

All columns are nullable additions via ADD COLUMN IF NOT EXISTS — no data loss, no
rewrite of existing rows.
*/

ALTER TABLE companies ADD COLUMN IF NOT EXISTS account_manager_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS service_relationship text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS onboarding_date date;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS contract_start_date date;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS contract_end_date date;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS became_client_at timestamptz;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS churned_at timestamptz;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS billing_email text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS payment_terms_days int;

CREATE INDEX IF NOT EXISTS idx_companies_account_manager_id ON companies (account_manager_id);

-- Stamp lifecycle timestamps automatically when status transitions, so
-- "how long has this client been active" / "when did they churn" is queryable
-- without relying on every caller to remember to set it.
CREATE OR REPLACE FUNCTION stamp_company_lifecycle_dates()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status IN ('onboarding','active') AND OLD.status NOT IN ('onboarding','active') AND NEW.became_client_at IS NULL THEN
    NEW.became_client_at := now();
  END IF;
  IF NEW.status = 'churned' AND OLD.status <> 'churned' THEN
    NEW.churned_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS stamp_lifecycle_dates_companies ON companies;
CREATE TRIGGER stamp_lifecycle_dates_companies
  BEFORE UPDATE ON companies
  FOR EACH ROW
  WHEN (NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION stamp_company_lifecycle_dates();

NOTIFY pgrst, 'reload schema';
