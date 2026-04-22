-- Private bucket for raw AI engine responses.
-- Service role bypasses RLS, so no policies needed — no direct client access.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'raw-responses',
  'raw-responses',
  false,
  5242880, -- 5 MB per file
  ARRAY['application/json']
)
ON CONFLICT (id) DO NOTHING;
