import * as vscode from "vscode";
import type { Lane, LaneStatus } from "../../lanes/types";
import { COMMANDS } from "../../constants";

const STATUS_ICONS: Record<LaneStatus, string> = {
  idle: "circle-outline",
  "agent-running": "sync~spin",
  "needs-attention": "bell",
  "pr-ready": "git-pull-request",
  error: "error",
};

const STATUS_LABELS: Record<LaneStatus, string> = {
  idle: "Idle",
  "agent-running": "Agent Running",
  "needs-attention": "Needs Attention",
  "pr-ready": "PR Ready",
  error: "Error",
};

export class LaneTreeItem extends vscode.TreeItem {
  constructor(public readonly lane: Lane) {
    super(lane.branchName, vscode.TreeItemCollapsibleState.None);

    this.description = STATUS_LABELS[lane.status];
    this.tooltip = new vscode.MarkdownString(
      `**Branch:** ${lane.branchName}\n\n` +
      `**Status:** ${STATUS_LABELS[lane.status]}\n\n` +
      (lane.description ? `**Description:** ${lane.description}\n\n` : "") +
      `**Path:** ${lane.worktreePath}` +
      (lane.prUrl ? `\n\n**PR:** [#${lane.prNumber}](${lane.prUrl})` : "")
    );

    this.iconPath = new vscode.ThemeIcon(STATUS_ICONS[lane.status]);
    this.contextValue = "lane";

    this.command = {
      command: COMMANDS.OPEN_LANE,
      title: "Open Lane",
      arguments: [lane.id],
    };
  }
}
