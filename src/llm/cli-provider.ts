import { spawn } from "child_process";
import { log, logError } from "../utils/logger";
import type { LlmProvider } from "./llm-provider";

/**
 * Runs prompts through the `claude` CLI (Claude Code), which uses OAuth auth —
 * so no API key is needed. The user just needs Claude Code installed and logged in.
 */
export class ClaudeCliProvider implements LlmProvider {
  readonly name = "claude-cli";

  async complete(userPrompt: string, systemPrompt?: string): Promise<string> {
    const fullPrompt = systemPrompt
      ? `${systemPrompt}\n\n---\n\n${userPrompt}`
      : userPrompt;

    return this.runClaude(fullPrompt);
  }

  private runClaude(prompt: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = spawn("claude", ["-p", prompt, "--output-format", "text"], {
        timeout: 120_000,
        env: { ...process.env },
      });

      let stdout = "";
      let stderr = "";

      child.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString();
      });
      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString();
      });

      child.on("error", (err) => {
        logError("claude CLI spawn error", err);
        reject(new Error(`Failed to start claude CLI: ${err.message}. Is Claude Code installed?`));
      });

      child.on("close", (code) => {
        if (code === 0) {
          log(`claude CLI responded (${stdout.length} chars)`);
          resolve(stdout.trim());
        } else {
          const msg = stderr.trim() || `claude exited with code ${code}`;
          reject(new Error(msg));
        }
      });
    });
  }

  async isAvailable(): Promise<boolean> {
    try {
      const result = await this.runClaude("Respond with only the word: ready");
      return result.toLowerCase().includes("ready");
    } catch {
      return false;
    }
  }
}

/**
 * Used by the agent loop to run a full agentic conversation turn via Claude CLI.
 * Since the CLI doesn't expose structured tool-use, we use a text-based protocol.
 */
export async function claudeCliAgentTurn(
  conversationText: string
): Promise<string> {
  const provider = new ClaudeCliProvider();
  return provider.complete(conversationText);
}
