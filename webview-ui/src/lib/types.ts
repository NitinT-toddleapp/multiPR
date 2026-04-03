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
  prNumber?: number;
  prUrl?: string;
}

export interface AgentMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
}

export interface ApprovalRequest {
  laneId: string;
  requestId: string;
  action: string;
  description: string;
}

export interface ReviewIssue {
  severity: "critical" | "warning" | "suggestion";
  file: string;
  line?: number;
  message: string;
  category: string;
}

export interface ReviewResult {
  summary: string;
  issues: ReviewIssue[];
  approved: boolean;
}

export interface Vulnerability {
  severity: "critical" | "high" | "medium" | "low";
  type: string;
  file: string;
  line?: number;
  description: string;
  recommendation: string;
}

export interface ScanResult {
  vulnerabilities: Vulnerability[];
  score: number;
  scanDate: string;
}

export interface PrInfo {
  number: number;
  url: string;
  title: string;
}
