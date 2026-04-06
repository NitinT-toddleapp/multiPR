import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";
import { exec, spawn } from "child_process";
import { promisify } from "util";
import { logError } from "../utils/logger";

const execAsync = promisify(exec);

export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export const AGENT_TOOLS: ToolDefinition[] = [
  {
    name: "read_file",
    description: "Read the contents of a file",
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "File path relative to worktree" },
      },
      required: ["path"],
    },
  },
  {
    name: "write_file",
    description: "Write content to a file (creates directories as needed)",
    input_schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "File path relative to worktree" },
        content: { type: "string", description: "File content" },
      },
      required: ["path", "content"],
    },
  },
  {
    name: "run_command",
    description: "Run a shell command in the worktree directory",
    input_schema: {
      type: "object",
      properties: {
        command: { type: "string", description: "Shell command to execute" },
      },
      required: ["command"],
    },
  },
  {
    name: "search_files",
    description: "Search for a pattern in files using grep",
    input_schema: {
      type: "object",
      properties: {
        pattern: { type: "string", description: "Search pattern (regex)" },
        glob: { type: "string", description: "File glob pattern, e.g. '*.ts'" },
      },
      required: ["pattern"],
    },
  },
  {
    name: "list_files",
    description: "List files in a directory",
    input_schema: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "Directory path relative to worktree (default: root)",
        },
      },
    },
  },
];

export class ToolExecutor {
  constructor(private readonly worktreePath: string) {}

  async execute(
    toolName: string,
    input: Record<string, unknown>
  ): Promise<string> {
    try {
      switch (toolName) {
        case "read_file":
          return this.readFile(input.path as string);
        case "write_file":
          return this.writeFile(input.path as string, input.content as string);
        case "run_command":
          return this.runCommand(input.command as string);
        case "search_files":
          return this.searchFiles(input.pattern as string, input.glob as string | undefined);
        case "list_files":
          return this.listFiles(input.path as string | undefined);
        default:
          return `Unknown tool: ${toolName}`;
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      logError(`Tool ${toolName} failed`, error);
      return `Error: ${msg}`;
    }
  }

  private async readFile(filePath: string): Promise<string> {
    const absolute = path.resolve(this.worktreePath, filePath);
    this.validatePath(absolute);
    return fs.promises.readFile(absolute, "utf-8");
  }

  private writeFile(filePath: string, content: string): string {
    const absolute = path.resolve(this.worktreePath, filePath);
    this.validatePath(absolute);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, content, "utf-8");
    return `File written: ${filePath}`;
  }

  private async runCommand(command: string): Promise<string> {
    const { stdout, stderr } = await execAsync(command, {
      cwd: this.worktreePath,
      timeout: 30_000,
      maxBuffer: 1024 * 1024,
    });
    return stdout + (stderr ? `\nSTDERR:\n${stderr}` : "");
  }

  private async searchFiles(pattern: string, glob?: string): Promise<string> {
    return new Promise((resolve) => {
      const args = ["-rn", pattern];
      if (glob) {
        args.push(`--include=${glob}`);
      }
      args.push(".");

      const child = spawn("grep", args, {
        cwd: this.worktreePath,
        stdio: ["ignore", "pipe", "pipe"],
      });

      let stdout = "";
      child.stdout.on("data", (chunk: Buffer) => { stdout += chunk.toString(); });
      child.on("close", () => resolve(stdout.trim() || "No matches found."));
      child.on("error", () => resolve("No matches found."));
    });
  }

  private async listFiles(dirPath?: string): Promise<string> {
    const absolute = path.resolve(this.worktreePath, dirPath ?? ".");
    this.validatePath(absolute);
    const entries = await fs.promises.readdir(absolute, { withFileTypes: true });
    return entries
      .map((e) => `${e.isDirectory() ? "d" : "f"} ${e.name}`)
      .join("\n");
  }

  private validatePath(absolute: string): void {
    const resolved = path.resolve(absolute);
    // Follow symlinks to prevent symlink-based path traversal
    let realResolved = resolved;
    try {
      realResolved = fs.realpathSync(resolved);
    } catch {
      // Path doesn't exist yet (e.g. new file write) — check parent dir instead
      try {
        realResolved = fs.realpathSync(path.dirname(resolved));
      } catch {
        // Parent doesn't exist either; fall back to unresolved check
      }
    }
    if (!realResolved.startsWith(path.resolve(this.worktreePath))) {
      throw new Error("Path traversal blocked: path is outside worktree");
    }
  }
}
