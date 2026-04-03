import Anthropic from "@anthropic-ai/sdk";
import { ToolExecutor, AGENT_TOOLS } from "./tool-executor";
import { EventBus } from "../events/event-bus";
import { log, logError } from "../utils/logger";
import type { AgentConfig, AgentMessage, AgentState, ToolCall } from "./types";

export class AgentSession {
  private client: Anthropic;
  private toolExecutor: ToolExecutor;
  private messages: AgentMessage[] = [];
  private conversationHistory: Anthropic.MessageParam[] = [];
  private state: AgentState = "idle";
  private abortController?: AbortController;
  private pendingApproval?: { resolve: (approved: boolean) => void };

  constructor(
    private readonly config: AgentConfig,
    private readonly eventBus: EventBus
  ) {
    this.client = new Anthropic({ apiKey: config.apiKey });
    this.toolExecutor = new ToolExecutor(config.worktreePath);
  }

  async sendMessage(userMessage: string): Promise<void> {
    this.addMessage("user", userMessage);
    this.conversationHistory.push({ role: "user", content: userMessage });

    this.setState("thinking");
    this.abortController = new AbortController();

    try {
      await this.runAgentLoop();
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

  private async runAgentLoop(): Promise<void> {
    while (true) {
      this.abortController?.signal.throwIfAborted();

      const response = await this.client.messages.create({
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
