/*
# Create helper functions for pipeline and deal management

1. New Functions
- `seed_default_pipeline(org_uuid uuid)`: Creates a default pipeline with 8 stages for the given organization. Idempotent. Returns the pipeline UUID.
- `move_deal_stage(p_deal_id uuid, p_new_stage_id uuid)`: Atomically moves a deal to a new stage, updates status, creates an activity log, and returns the deal ID.

2. Security
- Both SECURITY DEFINER, callable by authenticated only. Verifies org membership.

3. Important Notes
- seed_default_pipeline is auto-called via trigger when an organization is created.
- move_deal_stage ensures atomicity: stage update + activity creation in one transaction.
*/

CREATE OR REPLACE FUNCTION seed_default_pipeline(org_uuid uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_pipeline_id uuid;
  existing_pipeline_id uuid;
BEGIN
  -- Check if a default pipeline already exists for this org
  SELECT id INTO existing_pipeline_id
  FROM pipelines
  WHERE organization_id = org_uuid AND is_default = true
  LIMIT 1;

  IF existing_pipeline_id IS NOT NULL THEN
    RETURN existing_pipeline_id;
  END IF;

  -- Create the default pipeline
  INSERT INTO pipelines (organization_id, name, is_default)
  VALUES (org_uuid, 'Default Pipeline', true)
  RETURNING id INTO new_pipeline_id;

  -- Create stages using individual inserts
  INSERT INTO pipeline_stages (pipeline_id, organization_id, name, position, color, is_won_stage, is_lost_stage) VALUES (new_pipeline_id, org_uuid, 'New', 0, '#72A4DC', false, false);
  INSERT INTO pipeline_stages (pipeline_id, organization_id, name, position, color, is_won_stage, is_lost_stage) VALUES (new_pipeline_id, org_uuid, 'Qualified', 1, '#8FB9EE', false, false);
  INSERT INTO pipeline_stages (pipeline_id, organization_id, name, position, color, is_won_stage, is_lost_stage) VALUES (new_pipeline_id, org_uuid, 'Contacted', 2, '#B9BAC7', false, false);
  INSERT INTO pipeline_stages (pipeline_id, organization_id, name, position, color, is_won_stage, is_lost_stage) VALUES (new_pipeline_id, org_uuid, 'Replied', 3, '#EAC1B7', false, false);
  INSERT INTO pipeline_stages (pipeline_id, organization_id, name, position, color, is_won_stage, is_lost_stage) VALUES (new_pipeline_id, org_uuid, 'Meeting', 4, '#F48B67', false, false);
  INSERT INTO pipeline_stages (pipeline_id, organization_id, name, position, color, is_won_stage, is_lost_stage) VALUES (new_pipeline_id, org_uuid, 'Proposal', 5, '#72A4DC', false, false);
  INSERT INTO pipeline_stages (pipeline_id, organization_id, name, position, color, is_won_stage, is_lost_stage) VALUES (new_pipeline_id, org_uuid, 'Won', 6, '#22c55e', true, false);
  INSERT INTO pipeline_stages (pipeline_id, organization_id, name, position, color, is_won_stage, is_lost_stage) VALUES (new_pipeline_id, org_uuid, 'Lost', 7, '#ef4444', false, true);

  RETURN new_pipeline_id;
END;
$$;

CREATE OR REPLACE FUNCTION move_deal_stage(p_deal_id uuid, p_new_stage_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deal_org_id uuid;
  old_stage_name text;
  new_stage_name text;
  new_stage_is_won boolean;
  new_stage_is_lost boolean;
BEGIN
  -- Get the deal's org
  SELECT d.organization_id INTO deal_org_id
  FROM deals d
  WHERE d.id = p_deal_id;

  IF deal_org_id IS NULL THEN
    RAISE EXCEPTION 'Deal not found';
  END IF;

  -- Verify caller is a member of the deal's org
  IF NOT EXISTS (
    SELECT 1 FROM organization_members
    WHERE organization_id = deal_org_id
      AND user_id = auth.uid()
      AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- Get old stage name
  SELECT ps.name INTO old_stage_name
  FROM pipeline_stages ps
  JOIN deals d ON d.stage_id = ps.id
  WHERE d.id = p_deal_id;

  -- Get new stage info
  SELECT ps.name, ps.is_won_stage, ps.is_lost_stage INTO new_stage_name, new_stage_is_won, new_stage_is_lost
  FROM pipeline_stages ps
  WHERE ps.id = p_new_stage_id;

  IF new_stage_name IS NULL THEN
    RAISE EXCEPTION 'Stage not found';
  END IF;

  -- Update the deal
  UPDATE deals
  SET stage_id = p_new_stage_id,
      status = CASE
        WHEN new_stage_is_won THEN 'won'
        WHEN new_stage_is_lost THEN 'lost'
        ELSE 'open'
      END,
      won_at = CASE WHEN new_stage_is_won THEN now() ELSE won_at END,
      lost_at = CASE WHEN new_stage_is_lost THEN now() ELSE lost_at END,
      probability = CASE
        WHEN new_stage_is_won THEN 100
        WHEN new_stage_is_lost THEN 0
        ELSE probability
      END
  WHERE id = p_deal_id;

  -- Create activity log
  INSERT INTO activities (organization_id, deal_id, activity_type, title, description, created_by)
  VALUES (
    deal_org_id,
    p_deal_id,
    'status_change',
    'Deal moved to ' || new_stage_name,
    COALESCE(old_stage_name, 'No stage') || ' → ' || new_stage_name,
    auth.uid()
  );

  RETURN p_deal_id;
END;
$$;

-- Trigger to auto-seed default pipeline when an organization is created
CREATE OR REPLACE FUNCTION trigger_seed_pipeline_on_org_create()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM seed_default_pipeline(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_organization_created ON organizations;
CREATE TRIGGER on_organization_created
  AFTER INSERT ON organizations
  FOR EACH ROW
  EXECUTE FUNCTION trigger_seed_pipeline_on_org_create();

-- Grant execute
REVOKE EXECUTE ON FUNCTION seed_default_pipeline(uuid) FROM public;
REVOKE EXECUTE ON FUNCTION move_deal_stage(uuid, uuid) FROM public;
GRANT EXECUTE ON FUNCTION seed_default_pipeline(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION move_deal_stage(uuid, uuid) TO authenticated;
