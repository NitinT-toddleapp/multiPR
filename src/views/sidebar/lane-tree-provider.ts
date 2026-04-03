import * as vscode from "vscode";
import { LaneManager } from "../../lanes/lane-manager";
import { EventBus } from "../../events/event-bus";
import { LaneTreeItem } from "./lane-tree-item";

export class LaneTreeProvider implements vscode.TreeDataProvider<LaneTreeItem> {
  private changeEmitter = new vscode.EventEmitter<LaneTreeItem | undefined | void>();
  readonly onDidChangeTreeData = this.changeEmitter.event;
  private disposables: vscode.Disposable[] = [];

  constructor(private readonly laneManager: LaneManager, eventBus: EventBus) {
    this.disposables.push(
      eventBus.on("lane:created", () => this.refresh()),
      eventBus.on("lane:deleted", () => this.refresh()),
      eventBus.on("lane:statusChanged", () => this.refresh())
    );
  }

  refresh(): void {
    this.changeEmitter.fire();
  }

  getTreeItem(element: LaneTreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(): LaneTreeItem[] {
    return this.laneManager
      .getAllLanes()
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((lane) => new LaneTreeItem(lane));
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.changeEmitter.dispose();
  }
}
