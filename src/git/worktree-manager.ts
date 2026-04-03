import simpleGit, { SimpleGit } from "simple-git";
import * as vscode from "vscode";
import * as path from "path";
import * as fs from "fs";
import { log } from "../utils/logger";
import { CONFIG } from "../constants";
import type { WorktreeInfo } from "./types";

export class WorktreeManager {
  private git: SimpleGit;
  private worktreeBaseDir: string;

  constructor(private readonly repoRoot: string) {
    this.git = simpleGit(repoRoot);
    const configDir =
      vscode.workspace.getConfiguration().get<string>(CONFIG.WORKTREE_DIR) ??
      ".worktrees";
    this.worktreeBaseDir = path.join(repoRoot, configDir);
  }

  async createWorktree(branchName: string): Promise<WorktreeInfo> {
    const worktreePath = path.join(this.worktreeBaseDir, branchName);

    if (fs.existsSync(worktreePath)) {
      throw new Error(`Worktree already exists at ${worktreePath}`);
    }

    fs.mkdirSync(this.worktreeBaseDir, { recursive: true });

    await this.git.raw(["worktree", "add", "-b", branchName, worktreePath, "HEAD"]);

    log(`Worktree created: ${worktreePath} on branch ${branchName}`);

    return {
      path: worktreePath,
      branch: branchName,
      head: (await simpleGit(worktreePath).revparse(["HEAD"])).trim(),
      isMain: false,
    };
  }

  async removeWorktree(branchName: string): Promise<void> {
    const worktreePath = path.join(this.worktreeBaseDir, branchName);
    await this.git.raw(["worktree", "remove", worktreePath, "--force"]);
    try {
      await this.git.branch(["-D", branchName]);
    } catch {
      // Branch may already be deleted
    }
    log(`Worktree removed: ${worktreePath}`);
  }

  async listWorktrees(): Promise<WorktreeInfo[]> {
    const output = await this.git.raw(["worktree", "list", "--porcelain"]);
    const worktrees: WorktreeInfo[] = [];
    let current: Partial<WorktreeInfo> = {};

    for (const line of output.split("\n")) {
      if (line.startsWith("worktree ")) {
        current.path = line.slice(9);
      } else if (line.startsWith("HEAD ")) {
        current.head = line.slice(5);
      } else if (line.startsWith("branch ")) {
        current.branch = line.slice(7).replace("refs/heads/", "");
      } else if (line === "") {
        if (current.path && current.branch && current.head) {
          worktrees.push({
            path: current.path,
            branch: current.branch,
            head: current.head,
            isMain: current.path === this.repoRoot,
          });
        }
        current = {};
      }
    }

    return worktrees;
  }

  getWorktreePath(branchName: string): string {
    return path.join(this.worktreeBaseDir, branchName);
  }

  getBaseDir(): string {
    return this.worktreeBaseDir;
  }
}
