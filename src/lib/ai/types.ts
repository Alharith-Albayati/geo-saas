// ─── Engine identifiers ────────────────────────────────────────────────────────
// Must stay in sync with the engine_id postgres enum in schema.ts.

export type EngineId =
  | "openai"
  | "anthropic"
  | "gemini"
  | "perplexity"
  | "google_aio";

// ─── Per-engine response shape ─────────────────────────────────────────────────

export interface EngineResponse {
  engine: EngineId;
  /** The original prompt text sent to the engine. */
  prompt: string;
  /** Extracted plain-text answer. */
  text: string;
  /** URLs or citation objects surfaced by the engine's web-search. */
  citations: string[];
  /** Full raw API response — stored in Supabase Storage, not in Postgres. */
  raw: unknown;
  latencyMs: number;
  costUsd: number;
}

// ─── Adapter interface every engine module must implement ──────────────────────

export interface EngineAdapter {
  id: EngineId;
  /** Run a single prompt and return a structured response. */
  query(prompt: string, signal?: AbortSignal): Promise<EngineResponse>;
}

// ─── Prompt helpers ────────────────────────────────────────────────────────────

/** Canonical form used for deduplication and hashing. */
export function normalizePrompt(text: string): string {
  return text.toLowerCase().trim().replace(/\s+/g, " ");
}

/** 32-char hex prefix of the SHA-256 of the normalized prompt.
 *  Must match the logic in the DB schema (normalizedHash column). */
export async function hashPrompt(text: string): Promise<string> {
  const normalized = normalizePrompt(text);
  // crypto.subtle is available in both Edge and Node 18+.
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(normalized)
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}
