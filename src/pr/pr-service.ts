import * as vscode from "vscode";
import { GitService } from "../git/git-service";
import { log } from "../utils/logger";
import { CONFIG } from "../constants";
import type { LlmProvider } from "../llm/llm-provider";
import type { PullRequestInfo } from "./types";

export class PrService {
  constructor(private readonly gitService: GitService) {}

  private async getOctokit() {
    const token = vscode.workspace.getConfiguration().get<string>(CONFIG.GITHUB_TOKEN);
    if (!token) {
      throw new Error("GitHub token not configured. Set claudeMultiPr.githubToken in settings.");
    }
    const { Octokit } = await import("@octokit/rest");
    return new Octokit({ auth: token });
  }

  async createPr(
    worktreePath: string,
    branchName: string,
    baseBranch: string,
    /** Optional — if absent, a template description is used instead of AI generation. */
    provider?: LlmProvider
  ): Promise<PullRequestInfo> {
    const octokit = await this.getOctokit();

    await this.gitService.push(worktreePath, branchName);

    const diff = await this.gitService.getDiff(worktreePath);
    const commits = await this.gitService.getLog(worktreePath);

    const { title, body } = provider
      ? await this.generatePrDescription(diff, commits.map((c) => c.message), provider)
      : this.templatePrDescription(branchName, commits.map((c) => c.message));

    const { owner, repo } = await this.getRemoteInfo();

    const { data } = await octokit.pulls.create({
      owner,
      repo,
      title,
      body,
      head: branchName,
      base: baseBranch,
    });

    log(`PR created: ${data.html_url}`);

    return {
      number: data.number,
      url: data.html_url,
      title: data.title,
      body: data.body ?? "",
      branch: branchName,
      baseBranch,
      state: "open",
    };
  }

  private async generatePrDescription(
    diff: string,
    commitMessages: string[],
    provider: LlmProvider
  ): Promise<{ title: string; body: string }> {
    const truncatedDiff = diff.length > 15000 ? diff.slice(0, 15000) + "\n... (truncated)" : diff;

    const prompt = `Generate a PR title and description based on:

Commits:
${commitMessages.join("\n")}

Diff (may be truncated):
${truncatedDiff}

Respond in JSON format:
{"title": "short descriptive title", "body": "## Summary\\n...\\n## Changes\\n...\\n## Testing\\n..."}`;

    const text = await provider.complete(prompt);
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    } catch {
      // fallback
    }

    return { title: commitMessages[0] ?? "Update", body: text };
  }

  private templatePrDescription(
    branchName: string,
    commitMessages: string[]
  ): { title: string; body: string } {
    const title = commitMessages[0] ?? branchName;
    const body = `## Summary\n\n${commitMessages.map((m) => `- ${m}`).join("\n")}\n\n## Changes\n\n_Review the diff for details._\n\n## Testing\n\n_Manual testing required._`;
    return { title, body };
  }

  async generateCommitMessage(worktreePath: string, provider: LlmProvider): Promise<string> {
    const diff = await this.gitService.getDiff(worktreePath);
    if (!diff) {
      return "chore: no changes";
    }

    const truncatedDiff = diff.length > 10000 ? diff.slice(0, 10000) + "\n..." : diff;
    const text = await provider.complete(
      `Generate a single-line git commit message (conventional commits format) for this diff:\n\n${truncatedDiff}`
    );
    return text.trim().replace(/^["']|["']$/g, "");
  }

  private async getRemoteInfo(): Promise<{ owner: string; repo: string }> {
    const { exec } = await import("child_process");
    const { promisify } = await import("util");
    const execAsync = promisify(exec);

    const { stdout } = await execAsync("git remote get-url origin", {
      cwd: this.gitService.getRepoRoot(),
    });

    const url = stdout.trim();
    const match = url.match(/[:/]([^/]+)\/([^/.]+)(?:\.git)?$/);
    if (!match) {
      throw new Error(`Could not parse remote URL: ${url}`);
    }

    return { owner: match[1], repo: match[2] };
  }
}
