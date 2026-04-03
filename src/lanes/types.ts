export type LaneStatus =
  | "idle"
  | "agent-running"
  | "needs-attention"
  | "pr-ready"
  | "error";

export interface Lane {
  id: string;
  branchName: string;
  worktreePath: string;
  status: LaneStatus;
  description: string;
  createdAt: number;
  agentSessionId?: string;
  prNumber?: number;
  prUrl?: string;
}

export interface LaneConfig {
  branchName: string;
  description: string;
  baseBranch?: string;
}
