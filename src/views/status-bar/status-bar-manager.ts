import * as vscode from "vscode";
import { EventBus } from "../../events/event-bus";
import { LaneManager } from "../../lanes/lane-manager";

export class StatusBarManager {
  private item: vscode.StatusBarItem;
  private disposables: vscode.Disposable[] = [];

  constructor(laneManager: LaneManager, eventBus: EventBus) {
    this.item = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Left,
      100
    );
    this.item.command = "claudeMultiPr.newLane";
    this.item.tooltip = "Claude Multi-PR — click to create new lane";

    const update = () => {
      const lanes = laneManager.getAllLanes();
      const running = lanes.filter((l) => l.status === "agent-running").length;
      const attention = lanes.filter((l) => l.status === "needs-attention").length;

      let text = `$(git-branch) ${lanes.length} lane${lanes.length !== 1 ? "s" : ""}`;
      if (running > 0) {
        text += ` $(sync~spin) ${running}`;
      }
      if (attention > 0) {
        text += ` $(bell) ${attention}`;
      }

      this.item.text = text;
    };

    update();
    this.item.show();

    this.disposables.push(
      eventBus.on("lane:created", update),
      eventBus.on("lane:deleted", update),
      eventBus.on("lane:statusChanged", update)
    );
  }

  dispose(): void {
    this.item.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
