/*
# Fix security advisor findings

1. Fix `trigger_set_updated_at` search_path — add SET search_path = public to prevent search_path injection.
2. Revoke EXECUTE from anon for SECURITY DEFINER functions that require authentication:
   - create_organization_with_owner (requires auth.uid())
   - get_user_org_id (requires auth.uid())
   - is_org_admin (requires auth.uid())
   - is_org_owner (requires auth.uid())
3. Keep EXECUTE on is_setup_complete for anon — the /setup page calls it before the user is authenticated to determine if first-run bootstrap is needed. It only returns a boolean.
*/

-- Fix trigger_set_updated_at search_path
CREATE OR REPLACE FUNCTION trigger_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Revoke anon execute on authenticated-only SECURITY DEFINER functions
REVOKE EXECUTE ON FUNCTION create_organization_with_owner(text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION get_user_org_id() FROM anon;
REVOKE EXECUTE ON FUNCTION is_org_admin(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION is_org_owner(uuid) FROM anon;
