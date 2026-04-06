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

// Holds all workspace-scoped service instances so they can be torn down on folder change
interface WorkspaceServices {
  eventBus: EventBus;
  gitService: GitService;
  worktreeManager: WorktreeManager;
  laneManager: LaneManager;
  agentManager: AgentManager;
  prService: PrService;
  prReviewer: PrReviewer;
  treeProvider: LaneTreeProvider;
  treeView: vscode.TreeView<LaneTreeItem>;
  webviewProvider: WebviewProvider;
  statusBar: StatusBarManager;
  dispose(): void;
}

function initWorkspaceServices(
  folder: vscode.WorkspaceFolder,
  context: vscode.ExtensionContext,
  authProvider: ClaudeAuthProvider,
  vulnScanner: VulnerabilityScanner
): WorkspaceServices {
  const repoRoot = folder.uri.fsPath;

  const eventBus = new EventBus();
  const gitService = new GitService(repoRoot);
  const worktreeManager = new WorktreeManager(repoRoot);
  // Namespace persisted lanes per workspace so projects don't bleed into each other
  const scopedState: vscode.Memento = {
    get<T>(key: string, defaultValue?: T): T {
      return context.globalState.get<T>(`${repoRoot}:${key}`, defaultValue as T) as T;
    },
    update(key: string, value: unknown): Thenable<void> {
      return context.globalState.update(`${repoRoot}:${key}`, value);
    },
    keys(): readonly string[] {
      return context.globalState.keys().filter((k) => k.startsWith(`${repoRoot}:`));
    },
  };
  const laneManager = new LaneManager(worktreeManager, eventBus, scopedState);
  const agentManager = new AgentManager(eventBus);
  const prService = new PrService(gitService);
  const prReviewer = new PrReviewer(gitService);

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

  return {
    eventBus,
    gitService,
    worktreeManager,
    laneManager,
    agentManager,
    prService,
    prReviewer,
    treeProvider,
    treeView,
    webviewProvider,
    statusBar,
    dispose() {
      eventBus.dispose();
      agentManager.dispose();
      treeView.dispose();
      statusBar.dispose();
      webviewProvider.dispose();
      treeProvider.dispose();
    },
  };
}

export function activate(context: vscode.ExtensionContext): void {
  const outputChannel = vscode.window.createOutputChannel("Claude Multi-PR");
  initLogger(outputChannel);
  log("Activating Claude Multi-PR extension...");

  // Auth and scanner are not workspace-scoped — share across workspace changes
  const authProvider = new ClaudeAuthProvider(context);
  const vulnScanner = new VulnerabilityScanner();

  let services: WorkspaceServices | undefined;

  function setupForFolder(folder: vscode.WorkspaceFolder | undefined): void {
    services?.dispose();
    services = undefined;

    if (!folder) {
      vscode.window.showWarningMessage(
        "Claude Multi-PR: Open a git repository to use branch lanes."
      );
      return;
    }

    log(`Initializing services for workspace: ${folder.uri.fsPath}`);
    services = initWorkspaceServices(folder, context, authProvider, vulnScanner);
  }

  // Initialize for the current workspace folder
  setupForFolder(vscode.workspace.workspaceFolders?.[0]);

  // Re-initialize when workspace folders change (covers Dev Host folder switches)
  context.subscriptions.push(
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      setupForFolder(vscode.workspace.workspaceFolders?.[0]);
    })
  );

  // Commands — delegate to current services so they always target the active workspace
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMANDS.NEW_LANE, async () => {
      if (!services) { return; }
      const { laneManager, webviewProvider } = services;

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
      services?.webviewProvider.openLanePanel(laneId);
    }),

    vscode.commands.registerCommand(
      COMMANDS.DELETE_LANE,
      async (item: LaneTreeItem) => {
        if (!services) { return; }
        const { agentManager, laneManager } = services;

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
        if (!services) { return; }
        services.agentManager.stopSession(item.lane.id);
        services.laneManager.updateLaneStatus(item.lane.id, "idle");
      }
    ),

    vscode.commands.registerCommand(COMMANDS.REFRESH_LANES, () => {
      services?.treeProvider.refresh();
    }),

    vscode.commands.registerCommand(COMMANDS.IMPORT_WORKTREES, async () => {
      if (!services) { return; }
      const { worktreeManager, laneManager } = services;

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
      const folder = vscode.workspace.workspaceFolders?.[0];
      if (!folder) { return; }

      const rulesPath = vscode.Uri.joinPath(folder.uri, ".claude-rules.md");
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
    authProvider,
    outputChannel,
    { dispose: () => services?.dispose() }
  );

  log("Claude Multi-PR extension activated successfully.");
}

export function deactivate(): void {
  // All cleanup handled by disposables registered in activate()
}
