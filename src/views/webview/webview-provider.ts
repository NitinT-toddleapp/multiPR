import * as vscode from "vscode";
import * as crypto from "crypto";
import { LaneManager } from "../../lanes/lane-manager";
import { AgentManager } from "../../agents/agent-manager";
import { PrService } from "../../pr/pr-service";
import { PrReviewer } from "../../pr/pr-reviewer";
import { VulnerabilityScanner } from "../../pr/vulnerability-scanner";
import { ClaudeAuthProvider } from "../../auth/claude-auth-provider";
import { EventBus } from "../../events/event-bus";
import { createLlmProvider } from "../../llm/provider-factory";
import { logError } from "../../utils/logger";
import { postToWebview, sendStateUpdate } from "./state-sync";
import type { LlmProvider } from "../../llm/llm-provider";
import type { WebviewMessage } from "./message-handler";

function getNonce(): string {
  return crypto.randomBytes(16).toString("hex");
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export class WebviewProvider {
  private panels = new Map<string, vscode.WebviewPanel>();
  private disposables: vscode.Disposable[] = [];

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly laneManager: LaneManager,
    private readonly agentManager: AgentManager,
    private readonly prService: PrService,
    private readonly prReviewer: PrReviewer,
    private readonly vulnScanner: VulnerabilityScanner,
    private readonly authProvider: ClaudeAuthProvider,
    readonly eventBus: EventBus
  ) {
    this.disposables.push(
      eventBus.on("agent:message", (event) => {
        const panel = this.panels.get(event.laneId);
        if (panel) {
          postToWebview(panel, { type: "agentMessage", payload: event });
        }
      }),
      eventBus.on("agent:approvalRequest", (event) => {
        const panel = this.panels.get(event.laneId);
        if (panel) {
          postToWebview(panel, { type: "approvalRequest", payload: event });
        }
      })
    );
  }

  openLanePanel(laneId: string): void {
    const lane = this.laneManager.getLane(laneId);
    if (!lane) {
      vscode.window.showErrorMessage(`Lane not found: ${laneId}`);
      return;
    }

    const existing = this.panels.get(laneId);
    if (existing) {
      existing.reveal();
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      "claudeMultiPr.lane",
      lane.branchName,
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          vscode.Uri.joinPath(this.extensionUri, "webview-ui", "build"),
        ],
      }
    );

    panel.iconPath = new vscode.ThemeIcon("git-branch");
    panel.webview.html = this.getWebviewHtml(panel.webview, laneId);

    panel.webview.onDidReceiveMessage(
      (msg: WebviewMessage) => this.handleMessage(msg),
      undefined,
      this.disposables
    );

    panel.onDidDispose(() => {
      this.panels.delete(laneId);
    });

    this.panels.set(laneId, panel);

    const session = this.agentManager.getSession(laneId);
    sendStateUpdate(panel, lane, session?.getMessages() ?? []);
  }

  private async getLlmProvider(): Promise<LlmProvider | null> {
    const apiKey = await this.authProvider.getToken();
    return createLlmProvider(apiKey ?? undefined);
  }

  private async requireLlmProvider(msgType: string): Promise<LlmProvider | null> {
    const provider = await this.getLlmProvider();
    if (!provider) {
      vscode.window.showErrorMessage(
        `"${msgType}" requires an AI provider. ` +
        `Set claudeMultiPr.llmProvider to "claude-cli" (uses Claude Code) or "claude-api" (needs API key).`
      );
    }
    return provider;
  }

  private async handleMessage(msg: WebviewMessage): Promise<void> {
    const lane = this.laneManager.getLane(msg.laneId);
    if (!lane) {
      return;
    }

    try {
      switch (msg.type) {
        case "requestState": {
          const panel = this.panels.get(msg.laneId);
          if (panel) {
            const session = this.agentManager.getSession(msg.laneId);
            sendStateUpdate(panel, lane, session?.getMessages() ?? []);
          }
          break;
        }

        case "sendMessage": {
          const provider = await this.requireLlmProvider("sendMessage");
          if (!provider) {
            return;
          }

          let session = this.agentManager.getSession(msg.laneId);
          if (!session) {
            const apiKey = await this.authProvider.getToken();
            session = this.agentManager.createSession(
              msg.laneId,
              lane.branchName,
              lane.worktreePath,
              apiKey ? apiKey : provider
            );
          }

          this.laneManager.updateLaneStatus(msg.laneId, "agent-running");
          session.sendMessage(msg.payload as string).then(() => {
            this.laneManager.updateLaneStatus(msg.laneId, "idle");
          }).catch((err: Error) => {
            logError("Agent sendMessage failed", err);
            this.laneManager.updateLaneStatus(msg.laneId, "error");
          });
          break;
        }

        case "approveAction": {
          this.agentManager.getSession(msg.laneId)?.resolveApproval(true);
          break;
        }

        case "rejectAction": {
          this.agentManager.getSession(msg.laneId)?.resolveApproval(false);
          break;
        }

        case "stopAgent": {
          this.agentManager.stopSession(msg.laneId);
          this.laneManager.updateLaneStatus(msg.laneId, "idle");
          break;
        }

        case "createPr": {
          // PR creation works without AI — just uses a template description
          const provider = await this.getLlmProvider(); // optional
          const pr = await this.prService.createPr(
            lane.worktreePath,
            lane.branchName,
            "main",
            provider ?? undefined
          );
          lane.prNumber = pr.number;
          lane.prUrl = pr.url;
          this.laneManager.updateLaneStatus(msg.laneId, "pr-ready");
          this.panels.get(msg.laneId)?.webview.postMessage({ type: "prCreated", payload: pr });
          break;
        }

        case "reviewPr": {
          const provider = await this.requireLlmProvider("reviewPr");
          if (!provider) {
            return;
          }
          const review = await this.prReviewer.reviewChanges(lane.worktreePath, provider);
          this.panels.get(msg.laneId)?.webview.postMessage({ type: "reviewResult", payload: review });
          break;
        }

        case "scanVulnerabilities": {
          const provider = await this.requireLlmProvider("scanVulnerabilities");
          if (!provider) {
            return;
          }
          const scan = await this.vulnScanner.scan(lane.worktreePath, provider);
          this.panels.get(msg.laneId)?.webview.postMessage({ type: "scanResult", payload: scan });
          break;
        }

        case "generateCommit": {
          const provider = await this.requireLlmProvider("generateCommit");
          if (!provider) {
            return;
          }
          const message = await this.prService.generateCommitMessage(lane.worktreePath, provider);
          this.panels.get(msg.laneId)?.webview.postMessage({
            type: "agentMessage",
            payload: { role: "system", content: `Suggested commit message:\n\`${message}\`` },
          });
          break;
        }
      }
    } catch (error) {
      logError(`Error handling ${msg.type}`, error);
      this.panels.get(msg.laneId)?.webview.postMessage({
        type: "error",
        payload: { message: (error as Error).message },
      });
    }
  }

  private getWebviewHtml(webview: vscode.Webview, laneId: string): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, "webview-ui", "build", "assets", "index.js")
    );
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, "webview-ui", "build", "assets", "index.css")
    );
    const nonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <link href="${styleUri}" rel="stylesheet">
  <title>${escapeHtml(laneId)}</title>
</head>
<body>
  <div id="app" data-lane-id="${laneId}"></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }

  dispose(): void {
    for (const panel of this.panels.values()) {
      panel.dispose();
    }
    this.panels.clear();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
