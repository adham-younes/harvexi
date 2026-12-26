-- Dedicated, versioned fixtures. Never link the public API to a customer tenant.
CREATE TABLE public.hv_showcase (
  collection text NOT NULL CHECK (collection='open-2024-v1'),
  scene text NOT NULL,
  captured_at timestamptz NOT NULL CHECK(captured_at>='2024-01-01T00:00:00Z' AND captured_at<'2025-01-01T00:00:00Z'),
  frame jsonb NOT NULL CHECK(jsonb_typeof(frame)='object' AND frame->>'scene'=scene),
  PRIMARY KEY (collection, scene)
);
ALTER TABLE public.hv_showcase ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.hv_showcase FROM PUBLIC,anon,authenticated;
