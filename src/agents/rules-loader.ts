import * as fs from "fs";
import * as path from "path";
import { log } from "../utils/logger";

const RULES_FILES = [".claude-rules.md", ".clinerules", "AGENTS.md"];

export function loadRules(worktreePath: string): string {
  const rules: string[] = [];

  for (const filename of RULES_FILES) {
    const filePath = path.join(worktreePath, filename);
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, "utf-8");
      rules.push(`# Rules from ${filename}\n\n${content}`);
      log(`Loaded rules from ${filePath}`);
    }
  }

  return rules.length > 0
    ? rules.join("\n\n---\n\n")
    : "No project rules found. Follow standard best practices.";
}

export function getSystemPrompt(worktreePath: string, branchName: string): string {
  const projectRules = loadRules(worktreePath);

  return `You are a coding agent working on branch "${branchName}".
Your working directory is: ${worktreePath}

## Project Rules
${projectRules}

## Capabilities
- Read, create, and edit files in the working directory
- Run terminal commands
- Search code with grep
- Create git commits
- You are working in an isolated git worktree. Changes here do not affect other branches.

## Guidelines
- Write clean, tested code
- Follow existing project patterns
- Make small, focused commits
- Flag security concerns immediately
- Ask for approval before destructive operations`;
}
