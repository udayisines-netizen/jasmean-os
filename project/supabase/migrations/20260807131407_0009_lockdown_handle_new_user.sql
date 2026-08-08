/*
# Lock down handle_new_user trigger function

handle_new_user is a trigger function on auth.users — it should only be called
by the trigger, not via RPC. Revoke EXECUTE from public and anon so it cannot
be called directly via the REST API.
*/

REVOKE EXECUTE ON FUNCTION handle_new_user() FROM public;
REVOKE EXECUTE ON FUNCTION handle_new_user() FROM anon;
REVOKE EXECUTE ON FUNCTION handle_new_user() FROM authenticated;
