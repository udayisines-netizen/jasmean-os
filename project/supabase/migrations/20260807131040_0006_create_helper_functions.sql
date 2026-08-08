/*
# Create helper functions for setup and organization management

1. New Functions
- `is_setup_complete()`: returns true if at least one organization exists. Used by the /setup route to determine if first-run bootstrap is needed.
- `create_organization_with_owner(org_name, org_slug)`: atomically creates an organization and adds the current authenticated user as the owner. Returns the organization UUID. This is the only way organizations are created from the client.
- `get_user_org_id()`: returns the active organization_id for the current user. Used by services to scope queries.

2. Security
- `is_setup_complete`: SECURITY DEFINER, callable by authenticated. Reads organizations count (bypasses RLS since the function runs as owner).
- `create_organization_with_owner`: SECURITY DEFINER, callable by authenticated. Creates the org and the owner membership in a single transaction. Only works if the user does not already belong to an organization.
- `get_user_org_id`: SECURITY DEFINER, callable by authenticated. Returns the org ID for the current user's active membership.

3. Important Notes
- These functions are the bootstrap mechanism for the app.
- The /setup page calls is_setup_complete() to decide whether to show the setup form or redirect to /login.
- After signup, the setup page calls create_organization_with_owner() to create the Jasmean org and assign the owner role.
- get_user_org_id() is used by future services to scope all queries to the user's organization.
*/

-- Check if any organization exists (first-run detection)
CREATE OR REPLACE FUNCTION is_setup_complete()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM organizations LIMIT 1);
$$;

-- Create an organization with the current user as owner
CREATE OR REPLACE FUNCTION create_organization_with_owner(org_name text, org_slug text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_org_id uuid;
  existing_membership_count int;
BEGIN
  -- Ensure user is authenticated
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Prevent creating an org if user already has a membership
  SELECT count(*) INTO existing_membership_count
  FROM organization_members
  WHERE user_id = auth.uid();

  IF existing_membership_count > 0 THEN
    RAISE EXCEPTION 'User already belongs to an organization';
  END IF;

  -- Create the organization
  INSERT INTO organizations (name, slug)
  VALUES (org_name, org_slug)
  RETURNING id INTO new_org_id;

  -- Add current user as owner
  INSERT INTO organization_members (organization_id, user_id, role, status)
  VALUES (new_org_id, auth.uid(), 'owner', 'active');

  RETURN new_org_id;
END;
$$;

-- Get the current user's active organization ID
CREATE OR REPLACE FUNCTION get_user_org_id()
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT organization_id
  FROM organization_members
  WHERE user_id = auth.uid()
    AND status = 'active'
  LIMIT 1;
$$;

-- Grant execute to authenticated
GRANT EXECUTE ON FUNCTION is_setup_complete() TO authenticated;
GRANT EXECUTE ON FUNCTION create_organization_with_owner(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION get_user_org_id() TO authenticated;
