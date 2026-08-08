/*
# Fix anon execute on SECURITY DEFINER functions

PostgreSQL grants EXECUTE on functions to the `public` pseudo-role by default.
REVOKE FROM anon alone is not sufficient — anon still inherits EXECUTE through public.
This migration revokes from public and re-grants only to authenticated.
*/

REVOKE EXECUTE ON FUNCTION create_organization_with_owner(text, text) FROM public;
REVOKE EXECUTE ON FUNCTION get_user_org_id() FROM public;
REVOKE EXECUTE ON FUNCTION is_org_admin(uuid) FROM public;
REVOKE EXECUTE ON FUNCTION is_org_owner(uuid) FROM public;

GRANT EXECUTE ON FUNCTION create_organization_with_owner(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION get_user_org_id() TO authenticated;
GRANT EXECUTE ON FUNCTION is_org_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION is_org_owner(uuid) TO authenticated;

-- is_setup_complete stays callable by anon (needed before login to detect first-run)
REVOKE EXECUTE ON FUNCTION is_setup_complete() FROM public;
GRANT EXECUTE ON FUNCTION is_setup_complete() TO anon, authenticated;
