export interface LaneCreatedEvent {
  laneId: string;
  branchName: string;
  worktreePath: string;
}

export interface LaneDeletedEvent {
  laneId: string;
}

export interface LaneStatusChangedEvent {
  laneId: string;
  status: "idle" | "agent-running" | "needs-attention" | "pr-ready" | "error";
}

export interface AgentMessageEvent {
  laneId: string;
  role: "user" | "assistant" | "system";
  content: string;
  streaming: boolean;
}

export interface AgentApprovalRequestEvent {
  laneId: string;
  requestId: string;
  action: string;
  description: string;
}

export interface PrCreatedEvent {
  laneId: string;
  prUrl: string;
  prNumber: number;
}

export interface ExtensionEvents {
  "lane:created": LaneCreatedEvent;
  "lane:deleted": LaneDeletedEvent;
  "lane:statusChanged": LaneStatusChangedEvent;
  "agent:message": AgentMessageEvent;
  "agent:approvalRequest": AgentApprovalRequestEvent;
  "pr:created": PrCreatedEvent;
}
