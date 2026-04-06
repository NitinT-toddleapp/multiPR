export type AgentState =
  | "idle"
  | "thinking"
  | "executing"
  | "waiting-approval"
  | "error";

export interface AgentMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
  toolCalls?: ToolCall[];
}

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
  result?: string;
  approved?: boolean;
}

import type { LlmProvider } from "../llm/llm-provider";

export interface AgentConfig {
  laneId: string;
  branchName: string;
  worktreePath: string;
  /** Set when using direct Anthropic API key mode. */
  apiKey?: string;
  /** Set when using Claude CLI or OpenAI-compat mode. */
  provider?: LlmProvider;
  approvalMode: "manual" | "auto" | "auto-safe";
  systemPrompt: string;
}
