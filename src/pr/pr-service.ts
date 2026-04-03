import { Octokit } from "@octokit/rest";
import Anthropic from "@anthropic-ai/sdk";
import * as vscode from "vscode";
import { GitService } from "../git/git-service";
import { log } from "../utils/logger";
import { CONFIG } from "../constants";
import type { PullRequestInfo } from "./types";

export class PrService {
  private octokit: Octokit | undefined;

  constructor(private readonly gitService: GitService) {
    this.initOctokit();
  }

  private initOctokit(): void {
    const token = vscode.workspace.getConfiguration().get<string>(CONFIG.GITHUB_TOKEN);
    if (token) {
      this.octokit = new Octokit({ auth: token });
    }
  }

  async createPr(
    worktreePath: string,
    branchName: string,
    baseBranch: string,
    claudeApiKey: string
  ): Promise<PullRequestInfo> {
    if (!this.octokit) {
      throw new Error("GitHub token not configured. Set claudeMultiPr.githubToken in settings.");
    }

    await this.gitService.push(worktreePath, branchName);

    const diff = await this.gitService.getDiff(worktreePath);
    const commits = await this.gitService.getLog(worktreePath);
    const { title, body } = await this.generatePrDescription(
      diff,
      commits.map((c) => c.message),
      claudeApiKey
    );

    const { owner, repo } = await this.getRemoteInfo();

    const { data } = await this.octokit.pulls.create({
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
    apiKey: string
  ): Promise<{ title: string; body: string }> {
    const client = new Anthropic({ apiKey });
    const truncatedDiff = diff.length > 15000 ? diff.slice(0, 15000) + "\n... (truncated)" : diff;

    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      messages: [
        {
          role: "user",
          content: `Generate a PR title and description based on:

Commits:
${commitMessages.join("\n")}

Diff (may be truncated):
${truncatedDiff}

Respond in JSON format:
{"title": "short descriptive title", "body": "## Summary\\n...\\n## Changes\\n...\\n## Testing\\n..."}`,
        },
      ],
    });

    const text = response.content[0].type === "text" ? response.content[0].text : "";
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

  async generateCommitMessage(worktreePath: string, apiKey: string): Promise<string> {
    const diff = await this.gitService.getDiff(worktreePath);
    if (!diff) {
      return "chore: no changes";
    }

    const client = new Anthropic({ apiKey });
    const truncatedDiff = diff.length > 10000 ? diff.slice(0, 10000) + "\n..." : diff;

    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 200,
      messages: [
        {
          role: "user",
          content: `Generate a single-line git commit message (conventional commits format) for this diff:\n\n${truncatedDiff}`,
        },
      ],
    });

    const text = response.content[0].type === "text" ? response.content[0].text : "";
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
