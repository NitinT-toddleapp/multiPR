import Anthropic from "@anthropic-ai/sdk";
import type { LlmProvider } from "./llm-provider";

export class AnthropicProvider implements LlmProvider {
  readonly name = "claude-api";
  private client: Anthropic;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey });
  }

  async complete(userPrompt: string, systemPrompt?: string): Promise<string> {
    const response = await this.client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      ...(systemPrompt ? { system: systemPrompt } : {}),
      messages: [{ role: "user", content: userPrompt }],
    });

    const block = response.content[0];
    return block.type === "text" ? block.text : "";
  }

  async isAvailable(): Promise<boolean> {
    try {
      await this.client.messages.create({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 5,
        messages: [{ role: "user", content: "Hi" }],
      });
      return true;
    } catch {
      return false;
    }
  }
}
