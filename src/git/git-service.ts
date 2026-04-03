import simpleGit, { SimpleGit } from "simple-git";
import { log } from "../utils/logger";
import type { CommitInfo, DiffSummary } from "./types";

export class GitService {
  private git: SimpleGit;

  constructor(private readonly repoRoot: string) {
    this.git = simpleGit(repoRoot);
  }

  async isRepo(): Promise<boolean> {
    try {
      await this.git.revparse(["--git-dir"]);
      return true;
    } catch {
      return false;
    }
  }

  async getCurrentBranch(): Promise<string> {
    const result = await this.git.revparse(["--abbrev-ref", "HEAD"]);
    return result.trim();
  }

  async getStatus(worktreePath?: string): Promise<DiffSummary> {
    const git = worktreePath ? simpleGit(worktreePath) : this.git;
    const diff = await git.diffSummary(["--staged"]);
    const unstaged = await git.diffSummary();
    return {
      changed: diff.changed + unstaged.changed,
      insertions: diff.insertions + unstaged.insertions,
      deletions: diff.deletions + unstaged.deletions,
      files: [...diff.files, ...unstaged.files].map((f) => ({
        file: f.file,
        changes: "changes" in f ? f.changes : 0,
        insertions: "insertions" in f ? f.insertions : 0,
        deletions: "deletions" in f ? f.deletions : 0,
      })),
    };
  }

  async stageAll(worktreePath: string): Promise<void> {
    const git = simpleGit(worktreePath);
    await git.add("-A");
  }

  async commit(worktreePath: string, message: string): Promise<string> {
    const git = simpleGit(worktreePath);
    const result = await git.commit(message);
    log(`Committed in ${worktreePath}: ${result.commit}`);
    return result.commit;
  }

  async push(worktreePath: string, branch: string, remote = "origin"): Promise<void> {
    const git = simpleGit(worktreePath);
    await git.push(remote, branch, ["--set-upstream"]);
    log(`Pushed ${branch} to ${remote}`);
  }

  async getDiff(worktreePath: string): Promise<string> {
    const git = simpleGit(worktreePath);
    const staged = await git.diff(["--staged"]);
    const unstaged = await git.diff();
    return `${staged}\n${unstaged}`.trim();
  }

  async getLog(worktreePath: string, count = 10): Promise<CommitInfo[]> {
    const git = simpleGit(worktreePath);
    const result = await git.log({ maxCount: count });
    return result.all.map((entry) => ({
      hash: entry.hash,
      message: entry.message,
      author: entry.author_name,
      date: entry.date,
    }));
  }

  getRepoRoot(): string {
    return this.repoRoot;
  }
}
