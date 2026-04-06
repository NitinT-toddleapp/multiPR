import * as vscode from "vscode";
import { AnthropicProvider } from "./anthropic-provider";
import { ClaudeCliProvider } from "./cli-provider";
import { OpenAiCompatProvider } from "./openai-compat-provider";
import type { LlmProvider } from "./llm-provider";
import { log } from "../utils/logger";

export type ProviderMode = "auto" | "claude-api" | "claude-cli" | "openai-compatible" | "none";

/**
 * Builds the correct LlmProvider from VS Code settings + optional API key.
 *
 * Mode resolution order when mode === "auto":
 *   1. claude-api   (if apiKey is set)
 *   2. claude-cli   (if `claude` is in PATH)
 *   3. openai-compatible (if baseUrl is set)
 *   4. null
 */
export async function createLlmProvider(apiKey?: string): Promise<LlmProvider | null> {
  const config = vscode.workspace.getConfiguration();
  const mode = config.get<ProviderMode>("claudeMultiPr.llmProvider") ?? "auto";

  if (mode === "none") {
    return null;
  }

  if (mode === "claude-api" || (mode === "auto" && apiKey)) {
    if (!apiKey) {
      return null;
    }
    log("LLM provider: Anthropic API");
    return new AnthropicProvider(apiKey);
  }

  if (mode === "claude-cli") {
    log("LLM provider: Claude CLI");
    return new ClaudeCliProvider();
  }

  if (mode === "openai-compatible") {
    const baseUrl = config.get<string>("claudeMultiPr.openaiCompatBaseUrl") ?? "http://localhost:11434/v1";
    const model = config.get<string>("claudeMultiPr.openaiCompatModel") ?? "llama3";
    const oaiKey = config.get<string>("claudeMultiPr.openaiCompatApiKey") ?? "";
    log(`LLM provider: OpenAI-compat at ${baseUrl}`);
    return new OpenAiCompatProvider(baseUrl, model, oaiKey || undefined);
  }

  // mode === "auto" — try claude-cli, then openai-compat
  const cliProvider = new ClaudeCliProvider();
  try {
    const ok = await cliProvider.isAvailable();
    if (ok) {
      log("LLM provider: Claude CLI (auto-detected)");
      return cliProvider;
    }
  } catch {
    // not available
  }

  const baseUrl = config.get<string>("claudeMultiPr.openaiCompatBaseUrl") ?? "";
  if (baseUrl) {
    const model = config.get<string>("claudeMultiPr.openaiCompatModel") ?? "llama3";
    const oaiKey = config.get<string>("claudeMultiPr.openaiCompatApiKey") ?? "";
    log(`LLM provider: OpenAI-compat (auto-detected) at ${baseUrl}`);
    return new OpenAiCompatProvider(baseUrl, model, oaiKey || undefined);
  }

  log("LLM provider: none available");
  return null;
}
