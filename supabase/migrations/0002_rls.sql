-- ─── Helper: SECURITY DEFINER keeps policy SQL readable ──────────────────────
-- Runs as the function owner (postgres), so it can always read workspace_members
-- even though workspace_members itself has RLS enabled.

CREATE OR REPLACE FUNCTION is_workspace_member(ws_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM workspace_members
    WHERE workspace_id = ws_id
      AND user_id = auth.uid()
  )
$$;

-- ─── users ────────────────────────────────────────────────────────────────────

ALTER TABLE users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_read_own"
  ON users FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "users_update_own"
  ON users FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- ─── workspaces ───────────────────────────────────────────────────────────────

ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;

CREATE POLICY "workspaces_select"
  ON workspaces FOR SELECT
  USING (is_workspace_member(id));

CREATE POLICY "workspaces_insert"
  ON workspaces FOR INSERT
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "workspaces_update"
  ON workspaces FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_id = id
        AND user_id = auth.uid()
        AND role IN ('owner', 'admin')
    )
  );

-- ─── workspace_members ────────────────────────────────────────────────────────

ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "workspace_members_select"
  ON workspace_members FOR SELECT
  USING (is_workspace_member(workspace_id));

CREATE POLICY "workspace_members_insert"
  ON workspace_members FOR INSERT
  WITH CHECK (is_workspace_member(workspace_id));

CREATE POLICY "workspace_members_update"
  ON workspace_members FOR UPDATE
  USING (is_workspace_member(workspace_id));

CREATE POLICY "workspace_members_delete"
  ON workspace_members FOR DELETE
  USING (is_workspace_member(workspace_id));

-- ─── brands ───────────────────────────────────────────────────────────────────

ALTER TABLE brands ENABLE ROW LEVEL SECURITY;

CREATE POLICY "brands_select"
  ON brands FOR SELECT
  USING (is_workspace_member(workspace_id));

CREATE POLICY "brands_insert"
  ON brands FOR INSERT
  WITH CHECK (is_workspace_member(workspace_id));

CREATE POLICY "brands_update"
  ON brands FOR UPDATE
  USING (is_workspace_member(workspace_id));

CREATE POLICY "brands_delete"
  ON brands FOR DELETE
  USING (is_workspace_member(workspace_id));

-- ─── prompts ──────────────────────────────────────────────────────────────────
-- No workspace_id on prompts — resolve through brands.

ALTER TABLE prompts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "prompts_select"
  ON prompts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM brands b
      WHERE b.id = brand_id AND is_workspace_member(b.workspace_id)
    )
  );

CREATE POLICY "prompts_insert"
  ON prompts FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM brands b
      WHERE b.id = brand_id AND is_workspace_member(b.workspace_id)
    )
  );

CREATE POLICY "prompts_update"
  ON prompts FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM brands b
      WHERE b.id = brand_id AND is_workspace_member(b.workspace_id)
    )
  );

CREATE POLICY "prompts_delete"
  ON prompts FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM brands b
      WHERE b.id = brand_id AND is_workspace_member(b.workspace_id)
    )
  );

-- ─── competitors ──────────────────────────────────────────────────────────────
-- No workspace_id on competitors — resolve through brands.

ALTER TABLE competitors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "competitors_select"
  ON competitors FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM brands b
      WHERE b.id = brand_id AND is_workspace_member(b.workspace_id)
    )
  );

CREATE POLICY "competitors_insert"
  ON competitors FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM brands b
      WHERE b.id = brand_id AND is_workspace_member(b.workspace_id)
    )
  );

CREATE POLICY "competitors_update"
  ON competitors FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM brands b
      WHERE b.id = brand_id AND is_workspace_member(b.workspace_id)
    )
  );

CREATE POLICY "competitors_delete"
  ON competitors FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM brands b
      WHERE b.id = brand_id AND is_workspace_member(b.workspace_id)
    )
  );

-- ─── scans ────────────────────────────────────────────────────────────────────

ALTER TABLE scans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "scans_select"
  ON scans FOR SELECT
  USING (is_workspace_member(workspace_id));

CREATE POLICY "scans_insert"
  ON scans FOR INSERT
  WITH CHECK (is_workspace_member(workspace_id));

CREATE POLICY "scans_update"
  ON scans FOR UPDATE
  USING (is_workspace_member(workspace_id));

CREATE POLICY "scans_delete"
  ON scans FOR DELETE
  USING (is_workspace_member(workspace_id));

-- ─── scan_results ─────────────────────────────────────────────────────────────

ALTER TABLE scan_results ENABLE ROW LEVEL SECURITY;

CREATE POLICY "scan_results_select"
  ON scan_results FOR SELECT
  USING (is_workspace_member(workspace_id));

CREATE POLICY "scan_results_insert"
  ON scan_results FOR INSERT
  WITH CHECK (is_workspace_member(workspace_id));

CREATE POLICY "scan_results_update"
  ON scan_results FOR UPDATE
  USING (is_workspace_member(workspace_id));

CREATE POLICY "scan_results_delete"
  ON scan_results FOR DELETE
  USING (is_workspace_member(workspace_id));

-- ─── webhook_events ───────────────────────────────────────────────────────────
-- No policies intentionally — all direct access blocked.
-- Service role bypasses RLS, so Inngest/webhook handlers still work.

ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;
