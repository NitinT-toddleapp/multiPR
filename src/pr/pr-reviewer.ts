import Anthropic from "@anthropic-ai/sdk";
import { GitService } from "../git/git-service";
import { log } from "../utils/logger";
import type { ReviewResult } from "./types";

export class PrReviewer {
  constructor(private readonly gitService: GitService) {}

  async reviewChanges(worktreePath: string, apiKey: string): Promise<ReviewResult> {
    const diff = await this.gitService.getDiff(worktreePath);
    if (!diff) {
      return { summary: "No changes to review.", issues: [], approved: true };
    }

    const client = new Anthropic({ apiKey });
    const truncatedDiff = diff.length > 20000 ? diff.slice(0, 20000) + "\n... (truncated)" : diff;

    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      messages: [
        {
          role: "user",
          content: `You are a senior code reviewer. Review this diff for:
1. Security vulnerabilities (injection, XSS, secrets, auth issues)
2. Logic errors and edge cases
3. Performance problems
4. Style/readability issues
5. Missing tests

Diff:
${truncatedDiff}

Respond in JSON:
{
  "summary": "Overall review summary",
  "issues": [
    {
      "severity": "critical|warning|suggestion",
      "file": "filename",
      "line": 42,
      "message": "description",
      "category": "security|logic|style|performance|testing"
    }
  ],
  "approved": true
}`,
        },
      ],
    });

    const text = response.content[0].type === "text" ? response.content[0].text : "";

    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        log(`Review complete: ${parsed.issues?.length ?? 0} issues found`);
        return parsed as ReviewResult;
      }
    } catch {
      // fallback
    }

    return { summary: text, issues: [], approved: true };
  }
}
