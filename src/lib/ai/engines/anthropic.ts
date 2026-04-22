// Anthropic Claude Haiku with web_search_20250305 server-side tool.
// Web search results come back as WebSearchToolResultBlock with url fields.

import Anthropic from "@anthropic-ai/sdk";
import type { WebSearchToolResultBlock } from "@anthropic-ai/sdk/resources/messages/messages";
import type { EngineAdapter, EngineResponse } from "../types";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// claude-haiku-4-5 pricing: input $0.80/1M, output $4.00/1M
const COST_INPUT_PER_M = 0.8;
const COST_OUTPUT_PER_M = 4.0;

export const anthropicAdapter: EngineAdapter = {
  id: "anthropic",

  async query(prompt: string, signal?: AbortSignal): Promise<EngineResponse> {
    const timeout = signal ?? AbortSignal.timeout(30_000);
    const start = Date.now();

    const response = await client.messages.create(
      {
        model: "claude-haiku-4-5",
        max_tokens: 800,
        tools: [{ type: "web_search_20250305", name: "web_search" }],
        messages: [{ role: "user", content: prompt }],
      },
      { signal: timeout }
    );

    const latencyMs = Date.now() - start;

    let text = "";
    const citations: string[] = [];

    for (const block of response.content) {
      if (block.type === "text") {
        text += block.text;
      } else if (block.type === "web_search_tool_result") {
        // WebSearchToolResultBlock.content is either an error or an array
        // of WebSearchResultBlock, each with a .url citation.
        const wsBlock = block as WebSearchToolResultBlock;
        if (Array.isArray(wsBlock.content)) {
          for (const result of wsBlock.content) {
            if ("url" in result && result.url) {
              citations.push(result.url);
            }
          }
        }
      }
    }

    const usage = response.usage ?? { input_tokens: 0, output_tokens: 0 };
    const costUsd =
      (usage.input_tokens / 1_000_000) * COST_INPUT_PER_M +
      (usage.output_tokens / 1_000_000) * COST_OUTPUT_PER_M;

    return {
      engine: "anthropic",
      prompt,
      text: text.trim(),
      citations: [...new Set(citations)],
      raw: response,
      latencyMs,
      costUsd,
    };
  },
};
