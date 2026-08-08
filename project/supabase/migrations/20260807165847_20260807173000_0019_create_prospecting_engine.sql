/*
# Create the Jasmean prospecting engine foundation

1. New tables
- `prospect_searches`: organization-scoped queued searches and worker progress.
- `prospects`: scraped businesses linked to a search and optionally to an existing CRM company.
- `website_analyses`: worker-written technical website analysis results.
- `scoring_rules`: organization-scoped deterministic scoring rule catalog.
- `prospect_score_details`: matched rule contributions used to explain each prospect score.
- `workers`: lightweight organization-scoped worker heartbeat and job information.

2. Modified tables
- `leads.source_prospect_id`: preserves the source prospect when a prospect is converted to CRM.
- `companies`: adds normalized lookup indexes for duplicate detection.

3. Security
- Every new table has RLS enabled.
- Authenticated access is limited to active members of the row's organization.
- Worker claim and worker-owned updates are restricted to service_role.
- Frontend users can create and manage searches, read prospects and analyses, and manage scoring rules only when their organization role is owner or admin for rule changes.

4. Important notes
- Search status is constrained to the supported lifecycle; `paused` is reserved and not exposed by this lot.
- `claim_next_prospect_search` uses row locking and `SKIP LOCKED` so two workers cannot claim the same queued search.
- Scoring details are normalized rows rather than duplicated JSON on prospects.
*/

CREATE TABLE IF NOT EXISTS prospect_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  name text NOT NULL,
  industry text,
  keywords text[] NOT NULL DEFAULT '{}',
  city text,
  region text,
  country text,
  minimum_rating numeric,
  minimum_reviews integer,
  website_filter text NOT NULL DEFAULT 'any' CHECK (website_filter IN ('any', 'has_website', 'no_website')),
  target_count integer NOT NULL CHECK (target_count > 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'queued', 'running', 'paused', 'completed', 'failed', 'cancel_requested', 'cancelled')),
  processed_count integer NOT NULL DEFAULT 0 CHECK (processed_count >= 0),
  results_count integer NOT NULL DEFAULT 0 CHECK (results_count >= 0),
  qualified_count integer NOT NULL DEFAULT 0 CHECK (qualified_count >= 0),
  failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  progress integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  started_at timestamptz,
  completed_at timestamptz,
  error_message text,
  worker_id text,
  retried_from uuid REFERENCES prospect_searches(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS prospects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  search_id uuid NOT NULL REFERENCES prospect_searches(id) ON DELETE CASCADE,
  company_name text NOT NULL,
  industry text,
  website text,
  email text,
  phone text,
  address text,
  city text,
  postal_code text,
  country text,
  source text NOT NULL,
  source_url text,
  rating numeric,
  reviews_count integer,
  latitude numeric,
  longitude numeric,
  website_status text NOT NULL DEFAULT 'unknown' CHECK (website_status IN ('unknown', 'none', 'found', 'unreachable')),
  analysis_status text NOT NULL DEFAULT 'pending' CHECK (analysis_status IN ('pending', 'running', 'completed', 'failed', 'not_applicable')),
  score integer NOT NULL DEFAULT 0 CHECK (score BETWEEN 0 AND 100),
  priority text NOT NULL DEFAULT 'low' CHECK (priority IN ('high', 'medium', 'low')),
  crm_status text NOT NULL DEFAULT 'not_added' CHECK (crm_status IN ('not_added', 'added', 'duplicate', 'ignored')),
  existing_company_id uuid REFERENCES companies(id) ON DELETE SET NULL,
  ignored boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS website_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  prospect_id uuid NOT NULL REFERENCES prospects(id) ON DELETE CASCADE,
  url text NOT NULL,
  http_status integer,
  https_enabled boolean,
  responsive boolean,
  performance_score integer,
  seo_score integer,
  accessibility_score integer,
  best_practices_score integer,
  has_contact_form boolean,
  has_booking boolean,
  has_ecommerce boolean,
  has_clear_cta boolean,
  has_phone boolean,
  has_email boolean,
  has_social_links boolean,
  title text,
  meta_description text,
  h1 text,
  technology jsonb,
  pages_detected jsonb,
  load_time_ms integer,
  analysis_version text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  error_message text,
  analyzed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS scoring_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  key text NOT NULL,
  description text NOT NULL,
  category text NOT NULL CHECK (category IN ('website', 'business', 'visibility', 'conversion', 'contact')),
  condition_config jsonb NOT NULL DEFAULT '{}',
  points integer NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, key)
);

CREATE TABLE IF NOT EXISTS prospect_score_details (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  prospect_id uuid NOT NULL REFERENCES prospects(id) ON DELETE CASCADE,
  rule_id uuid REFERENCES scoring_rules(id) ON DELETE SET NULL,
  rule_key text NOT NULL,
  explanation text NOT NULL,
  points integer NOT NULL,
  matched boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS workers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  worker_key text NOT NULL,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'offline' CHECK (status IN ('online', 'busy', 'offline', 'error')),
  version text,
  last_seen_at timestamptz,
  current_job_id uuid REFERENCES prospect_searches(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, worker_key)
);

ALTER TABLE leads ADD COLUMN IF NOT EXISTS source_prospect_id uuid REFERENCES prospects(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_prospect_searches_org ON prospect_searches (organization_id);
CREATE INDEX IF NOT EXISTS idx_prospect_searches_status ON prospect_searches (status);
CREATE INDEX IF NOT EXISTS idx_prospect_searches_created_at ON prospect_searches (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_prospects_org ON prospects (organization_id);
CREATE INDEX IF NOT EXISTS idx_prospects_search ON prospects (search_id);
CREATE INDEX IF NOT EXISTS idx_prospects_score ON prospects (score DESC);
CREATE INDEX IF NOT EXISTS idx_prospects_priority ON prospects (priority);
CREATE INDEX IF NOT EXISTS idx_prospects_crm_status ON prospects (crm_status);
CREATE INDEX IF NOT EXISTS idx_prospects_city ON prospects (city);
CREATE INDEX IF NOT EXISTS idx_prospects_industry ON prospects (industry);
CREATE INDEX IF NOT EXISTS idx_prospects_website ON prospects (website);
CREATE INDEX IF NOT EXISTS idx_prospects_created_at ON prospects (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_website_analyses_org ON website_analyses (organization_id);
CREATE INDEX IF NOT EXISTS idx_website_analyses_prospect ON website_analyses (prospect_id);
CREATE INDEX IF NOT EXISTS idx_scoring_rules_org ON scoring_rules (organization_id, position);
CREATE INDEX IF NOT EXISTS idx_score_details_prospect ON prospect_score_details (prospect_id);
CREATE INDEX IF NOT EXISTS idx_workers_org ON workers (organization_id);
CREATE INDEX IF NOT EXISTS idx_companies_website_lower ON companies (lower(website)) WHERE website IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_companies_name_city_lower ON companies (lower(name), lower(city)) WHERE city IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_source_prospect ON leads (source_prospect_id);

CREATE OR REPLACE FUNCTION prospecting_is_org_member(p_org_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM organization_members
    WHERE organization_id = p_org_id AND user_id = auth.uid() AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION prospecting_is_org_admin(p_org_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM organization_members
    WHERE organization_id = p_org_id AND user_id = auth.uid() AND status = 'active' AND role IN ('owner', 'admin')
  );
$$;

ALTER TABLE prospect_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE prospects ENABLE ROW LEVEL SECURITY;
ALTER TABLE website_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE scoring_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE prospect_score_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE workers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS prospect_searches_select ON prospect_searches;
CREATE POLICY prospect_searches_select ON prospect_searches FOR SELECT TO authenticated USING (prospecting_is_org_member(organization_id));
DROP POLICY IF EXISTS prospect_searches_insert ON prospect_searches;
CREATE POLICY prospect_searches_insert ON prospect_searches FOR INSERT TO authenticated WITH CHECK (prospecting_is_org_member(organization_id) AND created_by = auth.uid());
DROP POLICY IF EXISTS prospect_searches_update ON prospect_searches;
CREATE POLICY prospect_searches_update ON prospect_searches FOR UPDATE TO authenticated USING (prospecting_is_org_member(organization_id)) WITH CHECK (prospecting_is_org_member(organization_id));
DROP POLICY IF EXISTS prospect_searches_delete ON prospect_searches;
CREATE POLICY prospect_searches_delete ON prospect_searches FOR DELETE TO authenticated USING (prospecting_is_org_member(organization_id));

DROP POLICY IF EXISTS prospects_select ON prospects;
CREATE POLICY prospects_select ON prospects FOR SELECT TO authenticated USING (prospecting_is_org_member(organization_id));
DROP POLICY IF EXISTS prospects_insert ON prospects;
CREATE POLICY prospects_insert ON prospects FOR INSERT TO authenticated WITH CHECK (prospecting_is_org_member(organization_id));
DROP POLICY IF EXISTS prospects_update ON prospects;
CREATE POLICY prospects_update ON prospects FOR UPDATE TO authenticated USING (prospecting_is_org_member(organization_id)) WITH CHECK (prospecting_is_org_member(organization_id));
DROP POLICY IF EXISTS prospects_delete ON prospects;
CREATE POLICY prospects_delete ON prospects FOR DELETE TO authenticated USING (prospecting_is_org_member(organization_id));

DROP POLICY IF EXISTS website_analyses_select ON website_analyses;
CREATE POLICY website_analyses_select ON website_analyses FOR SELECT TO authenticated USING (prospecting_is_org_member(organization_id));
DROP POLICY IF EXISTS website_analyses_insert ON website_analyses;
CREATE POLICY website_analyses_insert ON website_analyses FOR INSERT TO authenticated WITH CHECK (prospecting_is_org_member(organization_id));
DROP POLICY IF EXISTS website_analyses_update ON website_analyses;
CREATE POLICY website_analyses_update ON website_analyses FOR UPDATE TO authenticated USING (prospecting_is_org_member(organization_id)) WITH CHECK (prospecting_is_org_member(organization_id));
DROP POLICY IF EXISTS website_analyses_delete ON website_analyses;
CREATE POLICY website_analyses_delete ON website_analyses FOR DELETE TO authenticated USING (prospecting_is_org_member(organization_id));

DROP POLICY IF EXISTS scoring_rules_select ON scoring_rules;
CREATE POLICY scoring_rules_select ON scoring_rules FOR SELECT TO authenticated USING (prospecting_is_org_member(organization_id));
DROP POLICY IF EXISTS scoring_rules_insert ON scoring_rules;
CREATE POLICY scoring_rules_insert ON scoring_rules FOR INSERT TO authenticated WITH CHECK (prospecting_is_org_admin(organization_id));
DROP POLICY IF EXISTS scoring_rules_update ON scoring_rules;
CREATE POLICY scoring_rules_update ON scoring_rules FOR UPDATE TO authenticated USING (prospecting_is_org_admin(organization_id)) WITH CHECK (prospecting_is_org_admin(organization_id));
DROP POLICY IF EXISTS scoring_rules_delete ON scoring_rules;
CREATE POLICY scoring_rules_delete ON scoring_rules FOR DELETE TO authenticated USING (prospecting_is_org_admin(organization_id));

DROP POLICY IF EXISTS prospect_score_details_select ON prospect_score_details;
CREATE POLICY prospect_score_details_select ON prospect_score_details FOR SELECT TO authenticated USING (prospecting_is_org_member(organization_id));
DROP POLICY IF EXISTS prospect_score_details_insert ON prospect_score_details;
CREATE POLICY prospect_score_details_insert ON prospect_score_details FOR INSERT TO authenticated WITH CHECK (prospecting_is_org_member(organization_id));
DROP POLICY IF EXISTS prospect_score_details_update ON prospect_score_details;
CREATE POLICY prospect_score_details_update ON prospect_score_details FOR UPDATE TO authenticated USING (prospecting_is_org_member(organization_id)) WITH CHECK (prospecting_is_org_member(organization_id));
DROP POLICY IF EXISTS prospect_score_details_delete ON prospect_score_details;
CREATE POLICY prospect_score_details_delete ON prospect_score_details FOR DELETE TO authenticated USING (prospecting_is_org_member(organization_id));

DROP POLICY IF EXISTS workers_select ON workers;
CREATE POLICY workers_select ON workers FOR SELECT TO authenticated USING (prospecting_is_org_member(organization_id));
DROP POLICY IF EXISTS workers_insert ON workers;
CREATE POLICY workers_insert ON workers FOR INSERT TO authenticated WITH CHECK (false);
DROP POLICY IF EXISTS workers_update ON workers;
CREATE POLICY workers_update ON workers FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS workers_delete ON workers;
CREATE POLICY workers_delete ON workers FOR DELETE TO authenticated USING (false);

CREATE OR REPLACE FUNCTION claim_next_prospect_search(p_worker_id text)
RETURNS prospect_searches
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE claimed prospect_searches;
BEGIN
  IF auth.role() <> 'service_role' THEN RAISE EXCEPTION 'Not authorized'; END IF;
  SELECT * INTO claimed FROM prospect_searches
  WHERE status = 'queued'
  ORDER BY created_at
  FOR UPDATE SKIP LOCKED LIMIT 1;
  IF claimed.id IS NULL THEN RETURN NULL; END IF;
  UPDATE prospect_searches SET status = 'running', worker_id = p_worker_id, started_at = COALESCE(started_at, now()), updated_at = now()
  WHERE id = claimed.id RETURNING * INTO claimed;
  RETURN claimed;
END;
$$;
REVOKE ALL ON FUNCTION claim_next_prospect_search(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION claim_next_prospect_search(text) TO service_role;

CREATE OR REPLACE FUNCTION seed_default_scoring_rules(p_org_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.role() <> 'service_role' AND NOT prospecting_is_org_admin(p_org_id) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  INSERT INTO scoring_rules (organization_id, name, key, description, category, condition_config, points, position)
  VALUES
    (p_org_id, 'No website', 'no_website', 'The prospect has no website', 'website', '{"field":"website_status","value":"none"}', 35, 10),
    (p_org_id, 'Website unreachable', 'website_unreachable', 'The listed website cannot be reached', 'website', '{"field":"website_status","value":"unreachable"}', 25, 20),
    (p_org_id, 'Poor performance', 'poor_performance', 'Website performance is below 40', 'website', '{"field":"performance_score","lt":40}', 20, 30),
    (p_org_id, 'Fair performance', 'fair_performance', 'Website performance is between 40 and 59', 'website', '{"field":"performance_score","gte":40,"lt":60}', 12, 40),
    (p_org_id, 'No HTTPS', 'no_https', 'Website does not use HTTPS', 'website', '{"field":"https_enabled","value":false}', 10, 50),
    (p_org_id, 'Not responsive', 'not_responsive', 'Website is not responsive', 'website', '{"field":"responsive","value":false}', 20, 60),
    (p_org_id, 'No contact form', 'no_contact_form', 'No contact form was detected', 'contact', '{"field":"has_contact_form","value":false}', 10, 70),
    (p_org_id, 'No booking system', 'no_booking', 'No booking system was detected', 'conversion', '{"field":"has_booking","value":false}', 10, 80),
    (p_org_id, 'No e-commerce', 'no_ecommerce', 'No e-commerce capability was detected', 'conversion', '{"field":"has_ecommerce","value":false}', 5, 90),
    (p_org_id, 'No clear CTA', 'no_clear_cta', 'No clear call to action was detected', 'conversion', '{"field":"has_clear_cta","value":false}', 10, 100),
    (p_org_id, 'Strong rating', 'strong_rating', 'Rating is at least 4.3', 'business', '{"field":"rating","gte":4.3}', 8, 110),
    (p_org_id, 'High review volume', 'high_reviews', 'Review volume is at least 100', 'visibility', '{"field":"reviews_count","gte":100,"lt":500}', 8, 120),
    (p_org_id, 'Very high review volume', 'very_high_reviews', 'Review volume is at least 500', 'visibility', '{"field":"reviews_count","gte":500}', 12, 130),
    (p_org_id, 'Target industry', 'target_industry', 'Prospect matches the search industry', 'business', '{"field":"industry","matches_search":true}', 10, 140)
  ON CONFLICT (organization_id, key) DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION seed_default_scoring_rules(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION seed_default_scoring_rules(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
DROP TRIGGER IF EXISTS prospect_searches_updated_at ON prospect_searches;
CREATE TRIGGER prospect_searches_updated_at BEFORE UPDATE ON prospect_searches FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS prospects_updated_at ON prospects;
CREATE TRIGGER prospects_updated_at BEFORE UPDATE ON prospects FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS website_analyses_updated_at ON website_analyses;
CREATE TRIGGER website_analyses_updated_at BEFORE UPDATE ON website_analyses FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS scoring_rules_updated_at ON scoring_rules;
CREATE TRIGGER scoring_rules_updated_at BEFORE UPDATE ON scoring_rules FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS workers_updated_at ON workers;
CREATE TRIGGER workers_updated_at BEFORE UPDATE ON workers FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER PUBLICATION supabase_realtime ADD TABLE prospect_searches;
ALTER PUBLICATION supabase_realtime ADD TABLE prospects;
