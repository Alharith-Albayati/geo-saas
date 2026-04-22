// OpenAI Responses API with web_search_preview tool.
// Pricing: input $0.15/1M, output $0.60/1M, web_search_preview $0.0025/call.

import OpenAI from "openai";
import type { EngineAdapter, EngineResponse } from "../types";

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const MODEL = "gpt-4o-mini";
// Pricing per million tokens
const COST_INPUT_PER_M = 0.15;
const COST_OUTPUT_PER_M = 0.6;
const COST_PER_SEARCH_CALL = 0.0025;

export const openaiAdapter: EngineAdapter = {
  id: "openai",

  async query(prompt: string, signal?: AbortSignal): Promise<EngineResponse> {
    const timeout = signal ?? AbortSignal.timeout(30_000);
    const start = Date.now();

    const response = await client.responses.create(
      {
        model: MODEL,
        tools: [{ type: "web_search_preview" }],
        input: prompt,
        max_output_tokens: 800,
      },
      { signal: timeout }
    );

    const latencyMs = Date.now() - start;

    // Extract answer text and citation URLs from output items.
    let text = "";
    const citations: string[] = [];

    for (const item of response.output ?? []) {
      if (item.type === "message") {
        for (const block of item.content ?? []) {
          if (block.type === "output_text") {
            text += block.text;
            // url_citation annotations carry the retrieved source URLs.
            for (const ann of block.annotations ?? []) {
              if (ann.type === "url_citation" && ann.url) {
                citations.push(ann.url);
              }
            }
          }
        }
      }
    }

    // Cost = token cost + per-search-call fee
    const usage = response.usage ?? { input_tokens: 0, output_tokens: 0 };
    const searchCalls = (response.output ?? []).filter(
      (o) => o.type === "web_search_call"
    ).length;
    const costUsd =
      (usage.input_tokens / 1_000_000) * COST_INPUT_PER_M +
      (usage.output_tokens / 1_000_000) * COST_OUTPUT_PER_M +
      searchCalls * COST_PER_SEARCH_CALL;

    return {
      engine: "openai",
      prompt,
      text: text.trim(),
      citations: [...new Set(citations)],
      raw: response,
      latencyMs,
      costUsd,
    };
  },
};
