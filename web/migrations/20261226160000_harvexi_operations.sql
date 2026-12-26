-- Private operations. All reads go through the API with verified membership.
CREATE INDEX hv_visits_observation ON public.hv_visits(customer_id,field_id,scene);
CREATE TABLE public.hv_scans (
 customer_id uuid NOT NULL, field_id uuid NOT NULL,
 token uuid NOT NULL, checked_at timestamptz, locked_until timestamptz NOT NULL,
 outcome text NOT NULL CHECK(outcome IN ('checking','updated','unchanged','no_scene','cloudy','error','unavailable')),
 retry_after timestamptz NOT NULL DEFAULT NOW(),
 PRIMARY KEY(customer_id,field_id),
 FOREIGN KEY(customer_id,field_id) REFERENCES public.hv_fields(customer_id,id)
);
CREATE INDEX hv_due ON public.hv_scans(retry_after,locked_until);
CREATE TABLE public.hv_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),customer_id uuid NOT NULL, field_id uuid NOT NULL,
 subject text NOT NULL,kind text NOT NULL CHECK(kind IN ('soil','visit','task','water','analysis')),
 taken_on date NOT NULL, payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),
 done_at timestamptz,created_at timestamptz DEFAULT NOW() NOT NULL,
 FOREIGN KEY(customer_id,field_id) REFERENCES public.hv_fields(customer_id,id)
);
CREATE INDEX hv_log ON public.hv_records(customer_id,field_id,kind,taken_on DESC);
ALTER TABLE public.hv_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hv_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.hv_scans,public.hv_records FROM PUBLIC,anon,authenticated;
