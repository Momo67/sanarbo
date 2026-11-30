-- go_user.external_id is the Goeland user id, stored in tree_mobile as creator, last_modification_user
-- and id_validator: two users with the same id could not be told apart.
-- Users without a Goeland id (NULL or 0) are not concerned.
-- This fails if go_user already holds duplicates: check first with
-- SELECT external_id, array_agg(username) FROM go_user WHERE external_id > 0 GROUP BY 1 HAVING count(*) > 1;
CREATE UNIQUE INDEX IF NOT EXISTS go_user_unique_external_id ON public.go_user (external_id) WHERE external_id > 0;
