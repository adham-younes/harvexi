-- New Harvexi database only. Never apply to legacy Supabase or its AWS preview.
-- Write paths are restricted to the server. PostgreSQL branch owner must check tenant scope.
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;
CREATE TABLE public.hv_customers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL CHECK(char_length(name) BETWEEN 2 AND 90),
 plan text NOT NULL CHECK (plan IN ('grower','pro','team')),
 state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','suspended')),
 services text[] NOT NULL DEFAULT '{}' CHECK(services <@ ARRAY['monitor','visits','reports','advisor']::text[]),
 expires_on date, revision int NOT NULL DEFAULT 1, created_at timestamptz DEFAULT now() NOT NULL
);
CREATE TABLE public.hv_memberships (
 subject text PRIMARY KEY, customer_id uuid NOT NULL REFERENCES public.hv_customers(id),
 display_name text NOT NULL, added_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX hv_members_tenant ON public.hv_memberships(customer_id);
-- Never derive staff access from a user's submitted metadata or email.
CREATE TABLE public.hv_staff (
 subject text PRIMARY KEY, display_name text NOT NULL, enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE public.hv_fields (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 customer_id uuid NOT NULL REFERENCES public.hv_customers(id),
 name text NOT NULL CHECK(char_length(name) BETWEEN 1 AND 90), crop text NOT NULL DEFAULT '',
 boundary geometry(Polygon,4326) NOT NULL CHECK(ST_IsValid(boundary) AND NOT ST_IsEmpty(boundary)),
 boundary_hash text NOT NULL,
 area_ha double precision GENERATED ALWAYS AS (ST_Area(boundary::geography)/10000.0) STORED,
 sample boolean NOT NULL DEFAULT false, viewport jsonb, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(customer_id,id), UNIQUE(customer_id,boundary_hash)
);
CREATE INDEX hv_fields_boundary ON public.hv_fields USING GIST(boundary);
CREATE TABLE public.hv_observations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL, field_id uuid NOT NULL,
 scene text NOT NULL, captured_at timestamptz NOT NULL, platform text NOT NULL CHECK(platform IN ('S2','L8','L9')),
 processor text NOT NULL, boundary_hash text NOT NULL,
 frame jsonb NOT NULL CHECK(jsonb_typeof(frame)='object'),
 FOREIGN KEY(customer_id,field_id) REFERENCES public.hv_fields(customer_id,id),
 UNIQUE(customer_id,field_id,scene)
);
CREATE INDEX hv_timeline ON public.hv_observations(customer_id,field_id,captured_at DESC);
CREATE TABLE public.hv_visits (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL, field_id uuid NOT NULL,
 subject text NOT NULL, scene text NOT NULL, layer text NOT NULL, u double precision NOT NULL, v double precision NOT NULL,
 note text NOT NULL CHECK(char_length(note) BETWEEN 1 AND 1000), created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(customer_id,field_id,scene) REFERENCES public.hv_observations(customer_id,field_id,scene)
);
CREATE INDEX hv_visits_field ON public.hv_visits(customer_id,field_id,created_at DESC);
CREATE TABLE public.hv_admin_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor text NOT NULL, customer_id uuid NOT NULL REFERENCES public.hv_customers(id),
 action text NOT NULL CHECK(action IN ('created','updated')), before_state jsonb, after_state jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX hv_audit_customer ON public.hv_admin_audit(customer_id,created_at DESC);
-- Private tables do not need direct client grants. Requests pass through the tenant-scoped API.
-- Local test roles mirror the managed roles and are created by the test harness only.
DO $block$
DECLARE obj text;
BEGIN
 FOREACH obj IN ARRAY ARRAY['hv_customers','hv_memberships','hv_staff','hv_fields','hv_observations','hv_visits','hv_admin_audit']
 LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',obj);
  EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated',obj);
 END LOOP;
END $block$;
-- Only a signed in user may query their own membership through the Data API.
GRANT SELECT ON public.hv_memberships TO authenticated;
CREATE POLICY hv_my_membership ON public.hv_memberships FOR SELECT TO authenticated
 USING (subject = (select auth.uid())::text);
-- No Data API write grants, including for staff. Protect the audit trail from accidental app changes.
CREATE FUNCTION public.hv_keep_history() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN RAISE EXCEPTION 'immutable audit history'; END $$;
CREATE TRIGGER immutable_audit BEFORE UPDATE OR DELETE ON public.hv_admin_audit FOR EACH ROW EXECUTE FUNCTION public.hv_keep_history();
