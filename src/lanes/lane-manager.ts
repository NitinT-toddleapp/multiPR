import * as vscode from "vscode";
import { Disposable } from "../utils/disposable";
import { EventBus } from "../events/event-bus";
import { WorktreeManager } from "../git/worktree-manager";
import { log, logError } from "../utils/logger";
import { canTransition } from "./lane-state";
import type { Lane, LaneConfig, LaneStatus } from "./types";

export class LaneManager extends Disposable {
  private lanes = new Map<string, Lane>();

  constructor(
    private readonly worktreeManager: WorktreeManager,
    private readonly eventBus: EventBus,
    private readonly globalState: vscode.Memento
  ) {
    super();
    this.loadPersistedLanes();
  }

  async createLane(config: LaneConfig): Promise<Lane> {
    const id = crypto.randomUUID();
    const worktreeInfo = await this.worktreeManager.createWorktree(config.branchName);

    const lane: Lane = {
      id,
      branchName: config.branchName,
      worktreePath: worktreeInfo.path,
      status: "idle",
      description: config.description,
      createdAt: Date.now(),
    };

    this.lanes.set(id, lane);
    await this.persistLanes();

    this.eventBus.emit("lane:created", {
      laneId: id,
      branchName: config.branchName,
      worktreePath: worktreeInfo.path,
    });

    log(`Lane created: ${config.branchName} (${id})`);
    return lane;
  }

  async deleteLane(laneId: string): Promise<void> {
    const lane = this.lanes.get(laneId);
    if (!lane) {
      throw new Error(`Lane not found: ${laneId}`);
    }

    await this.worktreeManager.removeWorktree(lane.branchName);
    this.lanes.delete(laneId);
    await this.persistLanes();

    this.eventBus.emit("lane:deleted", { laneId });
    log(`Lane deleted: ${lane.branchName} (${laneId})`);
  }

  async importLane(branchName: string, worktreePath: string): Promise<Lane> {
    const id = crypto.randomUUID();
    const lane: Lane = {
      id,
      branchName,
      worktreePath,
      status: "idle",
      description: `Imported from existing worktree`,
      createdAt: Date.now(),
    };

    this.lanes.set(id, lane);
    await this.persistLanes();

    this.eventBus.emit("lane:created", {
      laneId: id,
      branchName,
      worktreePath,
    });

    log(`Lane imported: ${branchName} (${id})`);
    return lane;
  }

  updateLaneStatus(laneId: string, status: LaneStatus): void {
    const lane = this.lanes.get(laneId);
    if (!lane) {
      logError(`Lane not found: ${laneId}`);
      return;
    }

    if (!canTransition(lane.status, status)) {
      logError(`Invalid transition: ${lane.status} -> ${status}`);
      return;
    }

    lane.status = status;
    this.persistLanes();
    this.eventBus.emit("lane:statusChanged", { laneId, status });
  }

  getLane(laneId: string): Lane | undefined {
    return this.lanes.get(laneId);
  }

  getAllLanes(): Lane[] {
    return Array.from(this.lanes.values());
  }

  getLaneByBranch(branchName: string): Lane | undefined {
    return this.getAllLanes().find((l) => l.branchName === branchName);
  }

  private async persistLanes(): Promise<void> {
    const data = Array.from(this.lanes.entries());
    await this.globalState.update("lanes", data);
  }

  private loadPersistedLanes(): void {
    const data = this.globalState.get<Array<[string, Lane]>>("lanes", []);
    for (const [id, lane] of data) {
      this.lanes.set(id, lane);
    }
    log(`Loaded ${this.lanes.size} persisted lanes`);
  }
}
