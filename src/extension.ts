import * as vscode from "vscode";
import { COMMANDS, VIEWS } from "./constants";
import { initLogger, log } from "./utils/logger";
import { EventBus } from "./events/event-bus";
import { ClaudeAuthProvider } from "./auth/claude-auth-provider";
import { GitService } from "./git/git-service";
import { WorktreeManager } from "./git/worktree-manager";
import { LaneManager } from "./lanes/lane-manager";
import { AgentManager } from "./agents/agent-manager";
import { PrService } from "./pr/pr-service";
import { PrReviewer } from "./pr/pr-reviewer";
import { VulnerabilityScanner } from "./pr/vulnerability-scanner";
import { LaneTreeProvider } from "./views/sidebar/lane-tree-provider";
import { WebviewProvider } from "./views/webview/webview-provider";
import { StatusBarManager } from "./views/status-bar/status-bar-manager";
import type { LaneTreeItem } from "./views/sidebar/lane-tree-item";

export function activate(context: vscode.ExtensionContext): void {
  const outputChannel = vscode.window.createOutputChannel("Claude Multi-PR");
  initLogger(outputChannel);
  log("Activating Claude Multi-PR extension...");

  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (!workspaceFolder) {
    vscode.window.showWarningMessage(
      "Claude Multi-PR: Open a git repository to use branch lanes."
    );
    return;
  }

  const repoRoot = workspaceFolder.uri.fsPath;

  // Core services
  const eventBus = new EventBus();
  const authProvider = new ClaudeAuthProvider(context);
  const gitService = new GitService(repoRoot);
  const worktreeManager = new WorktreeManager(repoRoot);
  const laneManager = new LaneManager(worktreeManager, eventBus, context.globalState);
  const agentManager = new AgentManager(eventBus);
  const prService = new PrService(gitService);
  const prReviewer = new PrReviewer(gitService);
  const vulnScanner = new VulnerabilityScanner();

  // Views
  const treeProvider = new LaneTreeProvider(laneManager, eventBus);
  const treeView = vscode.window.createTreeView(VIEWS.LANES, {
    treeDataProvider: treeProvider,
    showCollapseAll: false,
  });

  const webviewProvider = new WebviewProvider(
    context.extensionUri,
    laneManager,
    agentManager,
    prService,
    prReviewer,
    vulnScanner,
    authProvider,
    eventBus
  );

  const statusBar = new StatusBarManager(laneManager, eventBus);

  // Commands
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMANDS.NEW_LANE, async () => {
      const branchName = await vscode.window.showInputBox({
        prompt: "Branch name for new lane",
        placeHolder: "feature/my-feature",
        validateInput: (v) =>
          v && /^[a-zA-Z0-9/_-]+$/.test(v) ? undefined : "Invalid branch name (use letters, numbers, /, -, _)",
      });
      if (!branchName) {
        return;
      }

      const description = await vscode.window.showInputBox({
        prompt: "What will you build in this lane? (optional)",
        placeHolder: "Add user authentication",
      });

      try {
        const lane = await laneManager.createLane({
          branchName,
          description: description ?? "",
        });
        webviewProvider.openLanePanel(lane.id);
      } catch (err) {
        vscode.window.showErrorMessage(
          `Failed to create lane: ${(err as Error).message}`
        );
      }
    }),

    vscode.commands.registerCommand(COMMANDS.OPEN_LANE, (laneId: string) => {
      webviewProvider.openLanePanel(laneId);
    }),

    vscode.commands.registerCommand(
      COMMANDS.DELETE_LANE,
      async (item: LaneTreeItem) => {
        const confirm = await vscode.window.showWarningMessage(
          `Delete lane "${item.lane.branchName}"? This removes the worktree and branch.`,
          { modal: true },
          "Delete"
        );
        if (confirm === "Delete") {
          agentManager.stopSession(item.lane.id);
          await laneManager.deleteLane(item.lane.id);
        }
      }
    ),

    vscode.commands.registerCommand(COMMANDS.SIGN_IN, async () => {
      try {
        await vscode.authentication.getSession("claude", ["claude-api"], {
          createIfNone: true,
        });
        vscode.window.showInformationMessage(
          "Signed in to Claude successfully."
        );
      } catch {
        vscode.window.showErrorMessage("Failed to sign in to Claude.");
      }
    }),

    vscode.commands.registerCommand(COMMANDS.SIGN_OUT, async () => {
      const sessions = await authProvider.getSessions();
      for (const session of sessions) {
        await authProvider.removeSession(session.id);
      }
      vscode.window.showInformationMessage("Signed out of Claude.");
    }),

    vscode.commands.registerCommand(
      COMMANDS.STOP_AGENT,
      (item: LaneTreeItem) => {
        agentManager.stopSession(item.lane.id);
        laneManager.updateLaneStatus(item.lane.id, "idle");
      }
    ),

    vscode.commands.registerCommand(COMMANDS.REFRESH_LANES, () => {
      treeProvider.refresh();
    }),

    vscode.commands.registerCommand(COMMANDS.IMPORT_WORKTREES, async () => {
      const allWorktrees = await worktreeManager.listWorktrees();
      const nonMain = allWorktrees.filter((wt) => !wt.isMain);
      const existingBranches = new Set(laneManager.getAllLanes().map((l) => l.branchName));
      const untracked = nonMain.filter((wt) => !existingBranches.has(wt.branch));

      if (untracked.length === 0) {
        vscode.window.showInformationMessage("No new worktrees found to import.");
        return;
      }

      const picks = untracked.map((wt) => ({
        label: wt.branch,
        description: wt.path,
        picked: true,
        wt,
      }));

      const selected = await vscode.window.showQuickPick(picks, {
        canPickMany: true,
        placeHolder: "Select worktrees to import as lanes",
        title: "Import Existing Worktrees",
      });

      if (!selected || selected.length === 0) {
        return;
      }

      let imported = 0;
      for (const item of selected) {
        try {
          await laneManager.importLane(item.wt.branch, item.wt.path);
          imported++;
        } catch (err) {
          vscode.window.showErrorMessage(
            `Failed to import ${item.wt.branch}: ${(err as Error).message}`
          );
        }
      }

      vscode.window.showInformationMessage(
        `Imported ${imported} lane${imported !== 1 ? "s" : ""}.`
      );
    }),

    vscode.commands.registerCommand(COMMANDS.EDIT_RULES, async () => {
      const rulesPath = vscode.Uri.joinPath(workspaceFolder.uri, ".claude-rules.md");
      try {
        await vscode.workspace.fs.stat(rulesPath);
      } catch {
        await vscode.workspace.fs.writeFile(
          rulesPath,
          Buffer.from(
            "# Agent Rules\n\n## Code Style\n- Follow existing patterns\n\n## Testing\n- Write tests for new features\n\n## Security\n- Never commit secrets\n- Validate all inputs\n"
          )
        );
      }
      await vscode.window.showTextDocument(rulesPath);
    })
  );

  // Register disposables
  context.subscriptions.push(
    eventBus,
    authProvider,
    agentManager,
    treeView,
    statusBar,
    { dispose: () => webviewProvider.dispose() },
    { dispose: () => treeProvider.dispose() },
    outputChannel
  );

  log("Claude Multi-PR extension activated successfully.");
}

export function deactivate(): void {
  // All cleanup handled by disposables registered in activate()
}
