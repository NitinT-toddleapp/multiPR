import Anthropic from "@anthropic-ai/sdk";
import { spawn } from "child_process";
import { ToolExecutor, AGENT_TOOLS } from "./tool-executor";
import { EventBus } from "../events/event-bus";
import { log, logError } from "../utils/logger";
import type { LlmProvider } from "../llm/llm-provider";
import type { AgentConfig, AgentMessage, AgentState, ToolCall } from "./types";

// ─── Text-protocol tool call format used by CLI/OpenAI-compat modes ─────────
// Claude is instructed to emit:  TOOL_CALL:{"tool":"read_file","input":{"path":"x"}}
const TOOL_CALL_RE = /TOOL_CALL:\s*(\{.*?\})\s*(?:\n|$)/gs;

const TOOL_SYSTEM_PROMPT = `You are a coding agent working inside a git worktree. You have access to the following tools:

${AGENT_TOOLS.map((t) => `- **${t.name}**: ${t.description}`).join("\n")}

To use a tool, emit a line in this EXACT format (no markdown, no extra text on that line):
TOOL_CALL:{"tool":"<name>","input":{<json params>}}

After receiving a TOOL_RESULT line, continue reasoning. When your task is complete, respond normally.
Never fabricate file contents — always use read_file first.`;

export class AgentSession {
  private toolExecutor: ToolExecutor;
  private messages: AgentMessage[] = [];
  private conversationHistory: Anthropic.MessageParam[] = [];
  private textHistory: Array<{ role: "user" | "assistant"; content: string }> = [];
  private state: AgentState = "idle";
  private abortController?: AbortController;
  private pendingApproval?: { resolve: (approved: boolean) => void };
  private useApiKey: boolean;
  private client?: Anthropic;

  constructor(
    private readonly config: AgentConfig & { provider?: LlmProvider },
    private readonly eventBus: EventBus
  ) {
    this.toolExecutor = new ToolExecutor(config.worktreePath);
    this.useApiKey = !!config.apiKey;
    if (this.useApiKey) {
      this.client = new Anthropic({ apiKey: config.apiKey });
    }
  }

  async sendMessage(userMessage: string): Promise<void> {
    this.addMessage("user", userMessage);
    this.setState("thinking");
    this.abortController = new AbortController();

    try {
      if (this.useApiKey && this.client) {
        this.conversationHistory.push({ role: "user", content: userMessage });
        await this.runApiLoop();
      } else if (this.config.provider) {
        this.textHistory.push({ role: "user", content: userMessage });
        await this.runCliLoop();
      } else {
        this.addMessage("system", "No LLM provider configured. Set up an API key, Claude CLI, or OpenAI-compatible endpoint.");
      }
    } catch (error) {
      if ((error as Error).name === "AbortError") {
        this.addMessage("system", "Agent stopped by user.");
      } else {
        logError("Agent error", error);
        this.addMessage("system", `Error: ${(error as Error).message}`);
        this.setState("error");
        return;
      }
    }

    this.setState("idle");
  }

  // ── Anthropic SDK loop (structured tool-use) ─────────────────────────────

  private async runApiLoop(): Promise<void> {
    while (true) {
      this.abortController?.signal.throwIfAborted();

      const response = await this.client!.messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 8096,
        system: this.config.systemPrompt,
        messages: this.conversationHistory,
        tools: AGENT_TOOLS as Anthropic.Tool[],
      });

      let textContent = "";
      const toolUses: Array<{ id: string; name: string; input: Record<string, unknown> }> = [];

      for (const block of response.content) {
        if (block.type === "text") {
          textContent += block.text;
        } else if (block.type === "tool_use") {
          toolUses.push({ id: block.id, name: block.name, input: block.input as Record<string, unknown> });
        }
      }

      if (textContent) {
        this.addMessage("assistant", textContent);
      }

      this.conversationHistory.push({ role: "assistant", content: response.content });

      if (toolUses.length === 0 || response.stop_reason === "end_turn") {
        break;
      }

      this.setState("executing");
      const toolResults: Anthropic.ToolResultBlockParam[] = [];

      for (const tool of toolUses) {
        const approved = await this.requestApproval(tool);
        if (!approved) {
          toolResults.push({
            type: "tool_result",
            tool_use_id: tool.id,
            content: "Tool call rejected by user.",
            is_error: true,
          });
          continue;
        }

        const result = await this.toolExecutor.execute(tool.name, tool.input);
        toolResults.push({ type: "tool_result", tool_use_id: tool.id, content: result });
      }

      this.conversationHistory.push({ role: "user", content: toolResults });
      this.setState("thinking");
    }
  }

  // ── Text-protocol loop (Claude CLI / OpenAI-compat) ───────────────────────

  private async runCliLoop(): Promise<void> {
    const maxIterations = 10;

    for (let i = 0; i < maxIterations; i++) {
      this.abortController?.signal.throwIfAborted();

      const prompt = this.buildCliPrompt();
      const response = await this.config.provider!.complete(prompt, TOOL_SYSTEM_PROMPT);

      // Extract tool calls
      const toolCalls: Array<{ tool: string; input: Record<string, unknown> }> = [];
      let cleanResponse = response;

      for (const match of response.matchAll(TOOL_CALL_RE)) {
        try {
          const parsed = JSON.parse(match[1]);
          toolCalls.push(parsed);
          cleanResponse = cleanResponse.replace(match[0], "").trim();
        } catch {
          // ignore malformed
        }
      }

      if (cleanResponse) {
        this.addMessage("assistant", cleanResponse);
        this.textHistory.push({ role: "assistant", content: cleanResponse });
      }

      if (toolCalls.length === 0) {
        break;
      }

      this.setState("executing");
      const toolResultLines: string[] = [];

      for (const call of toolCalls) {
        const fakeId = crypto.randomUUID();
        const approved = await this.requestApproval({ id: fakeId, name: call.tool, input: call.input });
        if (!approved) {
          toolResultLines.push(`TOOL_RESULT:{"tool":"${call.tool}","result":"Rejected by user."}`);
          continue;
        }

        const result = await this.toolExecutor.execute(call.tool, call.input);
        toolResultLines.push(`TOOL_RESULT:{"tool":"${call.tool}","result":${JSON.stringify(result)}}`);
      }

      const toolResultContent = toolResultLines.join("\n");
      this.textHistory.push({ role: "user", content: toolResultContent });
      this.setState("thinking");
    }
  }

  private buildCliPrompt(): string {
    return this.textHistory
      .map((m) => `[${m.role.toUpperCase()}]\n${m.content}`)
      .join("\n\n");
  }

  // ── Shared helpers ────────────────────────────────────────────────────────

  private async requestApproval(tool: { id: string; name: string; input: Record<string, unknown> }): Promise<boolean> {
    if (this.config.approvalMode === "auto") {
      return true;
    }

    if (this.config.approvalMode === "auto-safe") {
      const readOnly = ["read_file", "search_files", "list_files"];
      if (readOnly.includes(tool.name)) {
        return true;
      }
    }

    this.setState("waiting-approval");

    this.eventBus.emit("agent:approvalRequest", {
      laneId: this.config.laneId,
      requestId: tool.id,
      action: tool.name,
      description: JSON.stringify(tool.input, null, 2),
    });

    return new Promise((resolve) => {
      this.pendingApproval = { resolve };
    });
  }

  resolveApproval(approved: boolean): void {
    this.pendingApproval?.resolve(approved);
    this.pendingApproval = undefined;
  }

  stop(): void {
    this.abortController?.abort();
    if (this.pendingApproval) {
      this.pendingApproval.resolve(false);
      this.pendingApproval = undefined;
    }
  }

  getMessages(): AgentMessage[] {
    return [...this.messages];
  }

  getState(): AgentState {
    return this.state;
  }

  private setState(state: AgentState): void {
    this.state = state;
    const laneStatus =
      state === "waiting-approval" ? "needs-attention" :
      state === "idle" ? "idle" :
      state === "error" ? "error" :
      "agent-running";
    this.eventBus.emit("lane:statusChanged", { laneId: this.config.laneId, status: laneStatus });
  }

  private addMessage(role: "user" | "assistant" | "system", content: string): void {
    const msg: AgentMessage = {
      id: crypto.randomUUID(),
      role,
      content,
      timestamp: Date.now(),
    };
    this.messages.push(msg);
    this.eventBus.emit("agent:message", {
      laneId: this.config.laneId,
      role,
      content,
      streaming: false,
    });
  }
}
