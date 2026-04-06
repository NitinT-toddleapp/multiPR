import * as vscode from "vscode";
import { Disposable } from "../utils/disposable";
import { EventBus } from "../events/event-bus";
import { AgentSession } from "./agent-session";
import { getSystemPrompt } from "./rules-loader";
import { log } from "../utils/logger";
import { CONFIG } from "../constants";
import type { LlmProvider } from "../llm/llm-provider";

export class AgentManager extends Disposable {
  private sessions = new Map<string, AgentSession>();

  constructor(private readonly eventBus: EventBus) {
    super();
  }

  createSession(
    laneId: string,
    branchName: string,
    worktreePath: string,
    /** Pass an LlmProvider for CLI/OpenAI-compat, or a string API key for direct Anthropic. */
    providerOrKey: LlmProvider | string
  ): AgentSession {
    if (this.sessions.has(laneId)) {
      return this.sessions.get(laneId)!;
    }

    const maxAgents =
      vscode.workspace.getConfiguration().get<number>(CONFIG.MAX_PARALLEL_AGENTS) ?? 3;

    if (this.sessions.size >= maxAgents) {
      throw new Error(
        `Maximum parallel agents reached (${maxAgents}). Stop an existing agent first.`
      );
    }

    const approvalMode =
      vscode.workspace
        .getConfiguration()
        .get<"manual" | "auto" | "auto-safe">(CONFIG.APPROVAL_MODE) ?? "manual";

    const isApiKey = typeof providerOrKey === "string";

    const session = new AgentSession(
      {
        laneId,
        branchName,
        worktreePath,
        apiKey: isApiKey ? providerOrKey : undefined,
        provider: isApiKey ? undefined : providerOrKey,
        approvalMode,
        systemPrompt: getSystemPrompt(worktreePath, branchName),
      },
      this.eventBus
    );

    this.sessions.set(laneId, session);
    log(`Agent session created for lane ${laneId} (provider: ${isApiKey ? "api-key" : (providerOrKey as LlmProvider).name})`);
    return session;
  }

  getSession(laneId: string): AgentSession | undefined {
    return this.sessions.get(laneId);
  }

  stopSession(laneId: string): void {
    const session = this.sessions.get(laneId);
    if (session) {
      session.stop();
      this.sessions.delete(laneId);
      log(`Agent session stopped for lane ${laneId}`);
    }
  }

  stopAll(): void {
    for (const session of this.sessions.values()) {
      session.stop();
    }
    this.sessions.clear();
  }

  getActiveCount(): number {
    return this.sessions.size;
  }

  dispose(): void {
    this.stopAll();
    super.dispose();
  }
}
