// Perplexity Sonar via Chat Completions-compatible endpoint.
// Pricing: $1/1M input tokens, $1/1M output tokens.

import type { EngineAdapter, EngineResponse } from "../types";

const MODEL = "sonar";
const COST_PER_M = 1.0; // same for input and output

export const perplexityAdapter: EngineAdapter = {
  id: "perplexity",

  async query(prompt: string, signal?: AbortSignal): Promise<EngineResponse> {
    const timeout = signal ?? AbortSignal.timeout(30_000);
    const start = Date.now();

    const res = await fetch("https://api.perplexity.ai/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.PERPLEXITY_API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 800,
      }),
      signal: timeout,
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Perplexity ${res.status}: ${body}`);
    }

    const latencyMs = Date.now() - start;
    const data = (await res.json()) as {
      choices: { message: { content: string } }[];
      usage?: { prompt_tokens: number; completion_tokens: number };
      citations?: string[];
    };

    const text = data.choices[0]?.message?.content ?? "";
    const citations: string[] = data.citations ?? [];

    const usage = data.usage ?? { prompt_tokens: 0, completion_tokens: 0 };
    const costUsd =
      ((usage.prompt_tokens + usage.completion_tokens) / 1_000_000) *
      COST_PER_M;

    return {
      engine: "perplexity",
      prompt,
      text: text.trim(),
      citations: [...new Set(citations)],
      raw: data,
      latencyMs,
      costUsd,
    };
  },
};
