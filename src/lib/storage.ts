// Supabase Storage for raw engine responses.
// Uses service-role key so RLS never blocks background jobs.
// Bucket "raw-responses" must be private (created in 0003_storage.sql).

import { createClient } from "@supabase/supabase-js";
import type { EngineId } from "./ai/types";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const BUCKET = "raw-responses";

// ─── Path helper ──────────────────────────────────────────────────────────────

function storagePath(scanId: string, engine: EngineId, promptId: string) {
  // Group by scanId so all blobs for one scan can be listed or deleted together.
  return `${scanId}/${engine}/${promptId}.json`;
}

// ─── Upload ───────────────────────────────────────────────────────────────────

/**
 * Upload the raw engine JSON response to Storage.
 * Returns the storage path (stored in scan_results.raw_response_storage_key).
 */
export async function uploadRawResponse(
  scanId: string,
  engine: EngineId,
  promptId: string,
  json: unknown
): Promise<string> {
  const path = storagePath(scanId, engine, promptId);
  const body = JSON.stringify(json);

  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, body, {
      contentType: "application/json",
      upsert: true,
    });

  if (error) throw new Error(`Storage upload failed: ${error.message}`);
  return path;
}

// ─── Download ─────────────────────────────────────────────────────────────────

/** Fetch and parse a raw response blob by its storage path. */
export async function getRawResponse(path: string): Promise<unknown> {
  const { data, error } = await supabaseAdmin.storage
    .from(BUCKET)
    .download(path);

  if (error) throw new Error(`Storage download failed: ${error.message}`);
  const text = await data.text();
  return JSON.parse(text);
}
