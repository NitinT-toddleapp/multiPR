import * as vscode from "vscode";
import { AUTH_PROVIDER_ID, AUTH_PROVIDER_LABEL, CONTEXT } from "../constants";
import { createSession } from "./auth-session";
import { log } from "../utils/logger";

const SECRET_KEY = "claude-multi-pr.apiKey";

export class ClaudeAuthProvider
  implements vscode.AuthenticationProvider, vscode.Disposable
{
  private sessionChangeEmitter =
    new vscode.EventEmitter<vscode.AuthenticationProviderAuthenticationSessionsChangeEvent>();
  private disposables: vscode.Disposable[] = [];
  private currentSession: vscode.AuthenticationSession | undefined;

  readonly onDidChangeSessions = this.sessionChangeEmitter.event;

  constructor(private readonly context: vscode.ExtensionContext) {
    this.disposables.push(
      vscode.authentication.registerAuthenticationProvider(
        AUTH_PROVIDER_ID,
        AUTH_PROVIDER_LABEL,
        this,
        { supportsMultipleAccounts: false }
      )
    );
  }

  async getSessions(
    _scopes?: readonly string[]
  ): Promise<vscode.AuthenticationSession[]> {
    const stored = await this.context.secrets.get(SECRET_KEY);
    if (!stored) {
      await vscode.commands.executeCommand("setContext", CONTEXT.IS_SIGNED_IN, false);
      return [];
    }

    if (!this.currentSession) {
      this.currentSession = createSession(stored, {
        id: "claude-user",
        label: "Claude API User",
      });
    }

    await vscode.commands.executeCommand("setContext", CONTEXT.IS_SIGNED_IN, true);
    return [this.currentSession];
  }

  async createSession(
    _scopes: readonly string[]
  ): Promise<vscode.AuthenticationSession> {
    const apiKey = await vscode.window.showInputBox({
      prompt: "Enter your Claude API key (starts with sk-ant-)",
      password: true,
      placeHolder: "sk-ant-...",
      validateInput: (value) => {
        if (!value || !value.startsWith("sk-ant-")) {
          return "API key must start with sk-ant-";
        }
        return undefined;
      },
    });

    if (!apiKey) {
      throw new Error("Authentication cancelled");
    }

    await this.context.secrets.store(SECRET_KEY, apiKey);
    log("Claude API key stored successfully");

    this.currentSession = createSession(apiKey, {
      id: "claude-user",
      label: "Claude API User",
    });

    this.sessionChangeEmitter.fire({
      added: [this.currentSession],
      removed: [],
      changed: [],
    });

    await vscode.commands.executeCommand("setContext", CONTEXT.IS_SIGNED_IN, true);
    return this.currentSession;
  }

  async removeSession(_sessionId: string): Promise<void> {
    const removed = this.currentSession;
    this.currentSession = undefined;
    await this.context.secrets.delete(SECRET_KEY);
    await vscode.commands.executeCommand("setContext", CONTEXT.IS_SIGNED_IN, false);

    if (removed) {
      this.sessionChangeEmitter.fire({
        added: [],
        removed: [removed],
        changed: [],
      });
    }
    log("Claude session removed");
  }

  async getToken(): Promise<string | undefined> {
    const sessions = await this.getSessions();
    return sessions[0]?.accessToken;
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.sessionChangeEmitter.dispose();
  }
}
