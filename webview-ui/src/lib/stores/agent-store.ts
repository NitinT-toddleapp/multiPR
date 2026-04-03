import { writable } from "svelte/store";
import type { AgentMessage, ApprovalRequest } from "../types";

export const messages = writable<AgentMessage[]>([]);
export const pendingApproval = writable<ApprovalRequest | null>(null);
export const isAgentRunning = writable(false);
