import type { LaneStatus } from "./types";

const VALID_TRANSITIONS: Record<LaneStatus, LaneStatus[]> = {
  idle: ["agent-running", "error"],
  "agent-running": ["idle", "needs-attention", "pr-ready", "error"],
  "needs-attention": ["agent-running", "idle", "error"],
  "pr-ready": ["idle", "agent-running", "error"],
  error: ["idle", "agent-running"],
};

export function canTransition(from: LaneStatus, to: LaneStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}
