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

export interface AgentConfig {
  laneId: string;
  branchName: string;
  worktreePath: string;
  apiKey: string;
  approvalMode: "manual" | "auto" | "auto-safe";
  systemPrompt: string;
}
