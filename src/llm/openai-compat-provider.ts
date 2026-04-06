import type { LlmProvider } from "./llm-provider";
import { log } from "../utils/logger";

interface OaiMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface OaiResponse {
  choices: Array<{ message: { content: string } }>;
}

/**
 * Any OpenAI-compatible endpoint: LM Studio, Ollama (with openai shim),
 * Jan, LocalAI, Mistral API, Together AI, etc.
 */
export class OpenAiCompatProvider implements LlmProvider {
  readonly name = "openai-compatible";

  constructor(
    private readonly baseUrl: string,
    private readonly model: string,
    private readonly apiKey: string = "sk-no-key"
  ) {}

  async complete(userPrompt: string, systemPrompt?: string): Promise<string> {
    const messages: OaiMessage[] = [];
    if (systemPrompt) {
      messages.push({ role: "system", content: systemPrompt });
    }
    messages.push({ role: "user", content: userPrompt });

    const url = `${this.baseUrl.replace(/\/$/, "")}/chat/completions`;

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({ model: this.model, messages, max_tokens: 4096 }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`OpenAI-compat API error ${res.status}: ${text.slice(0, 200)}`);
    }

    const data = (await res.json()) as OaiResponse;
    const text = data.choices?.[0]?.message?.content ?? "";
    log(`OpenAI-compat responded via ${this.baseUrl} (${text.length} chars)`);
    return text.trim();
  }

  async isAvailable(): Promise<boolean> {
    try {
      const result = await this.complete("Respond with one word: ready");
      return result.length > 0;
    } catch {
      return false;
    }
  }
}
