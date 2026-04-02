# Multi-PR Agentic VS Code Extension - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an open-source VS Code extension that enables parallel multi-branch development with Claude AI agents, OAuth authentication, PR automation, and vulnerability scanning.

**Architecture:** Extension host manages git worktrees as isolated "lanes" shown in a sidebar TreeView. Each lane has its own Claude agent session communicating via webview message passing. A central message bus coordinates state between the sidebar, lane webviews, and agent sessions. GitHub integration via Octokit handles PR lifecycle.

**Tech Stack:** TypeScript, esbuild, Svelte 5, Vite, VS Code Extension API, simple-git, @anthropic-ai/sdk, @octokit/rest

---

## File Structure

```
claude-multi-pr/
├── package.json                          # Extension manifest, commands, views, auth provider
├── tsconfig.json                         # TypeScript config
├── esbuild.config.mjs                    # Extension bundler config
├── .vscodeignore                         # Files excluded from VSIX
├── README.md                             # User docs
├── CHANGELOG.md                          # Version history
├── .claude-rules.md                      # Default agent rules template
│
├── src/
│   ├── extension.ts                      # Activation, command registration, DI wiring
│   ├── constants.ts                      # Extension IDs, command names, config keys
│   │
│   ├── auth/
│   │   ├── claude-auth-provider.ts       # VS Code AuthenticationProvider for Claude OAuth
│   │   └── auth-session.ts               # Session type, token refresh logic
│   │
│   ├── git/
│   │   ├── git-service.ts               # Git operations: worktree CRUD, branch, commit, status
│   │   ├── worktree-manager.ts          # Manages lifecycle of worktree directories
│   │   └── types.ts                     # WorktreeInfo, BranchStatus types
│   │
│   ├── lanes/
│   │   ├── lane-manager.ts              # CRUD for lanes, maps lane ↔ worktree ↔ agent
│   │   ├── lane-state.ts                # Lane status enum, state machine
│   │   └── types.ts                     # Lane, LaneConfig, LaneStatus types
│   │
│   ├── agents/
│   │   ├── agent-manager.ts             # Pool of agent sessions, lifecycle management
│   │   ├── agent-session.ts             # Single Claude conversation, tool execution
│   │   ├── tool-executor.ts             # File ops, terminal, search tools for agent
│   │   ├── rules-loader.ts             # Load .claude-rules.md, merge project + lane rules
│   │   └── types.ts                     # AgentMessage, AgentState, ToolCall types
│   │
│   ├── pr/
│   │   ├── pr-service.ts               # Create PR, generate description, push branch
│   │   ├── pr-reviewer.ts              # AI-powered code review via Claude
│   │   ├── vulnerability-scanner.ts    # Security scanning: injection, XSS, secrets, deps
│   │   └── types.ts                    # PullRequest, ReviewResult, ScanResult types
│   │
│   ├── views/
│   │   ├── sidebar/
│   │   │   ├── lane-tree-provider.ts   # TreeDataProvider for sidebar lane list
│   │   │   └── lane-tree-item.ts       # TreeItem with status icons
│   │   │
│   │   ├── webview/
│   │   │   ├── webview-provider.ts     # Creates/manages webview panels per lane
│   │   │   ├── message-handler.ts      # Routes webview ↔ extension messages
│   │   │   └── state-sync.ts           # Keeps webview state in sync with extension
│   │   │
│   │   └── status-bar/
│   │       └── status-bar-manager.ts   # Shows active lanes count, agent status
│   │
│   ├── events/
│   │   ├── event-bus.ts                # Central typed EventEmitter for cross-component comms
│   │   └── events.ts                   # Event type definitions
│   │
│   └── utils/
│       ├── logger.ts                   # Output channel logging
│       └── disposable.ts              # Base class for disposable resources
│
├── webview-ui/                          # Svelte 5 webview frontend
│   ├── package.json                     # Svelte/Vite deps
│   ├── vite.config.ts                   # Vite config for webview build
│   ├── tsconfig.json
│   ├── src/
│   │   ├── main.ts                     # Svelte app entry
│   │   ├── App.svelte                  # Root component, message routing
│   │   ├── lib/
│   │   │   ├── vscode-api.ts          # acquireVsCodeApi wrapper
│   │   │   ├── stores/
│   │   │   │   ├── lane-store.ts      # Current lane state
│   │   │   │   ├── agent-store.ts     # Agent messages, status
│   │   │   │   └── pr-store.ts        # PR status, review results
│   │   │   │
│   │   │   ├── components/
│   │   │   │   ├── LaneDashboard.svelte    # Main lane view: agent chat + file changes
│   │   │   │   ├── AgentChat.svelte        # Chat messages, streaming, approval buttons
│   │   │   │   ├── FileChanges.svelte      # Diff viewer for lane's changes
│   │   │   │   ├── PrPanel.svelte          # PR creation form, review results
│   │   │   │   ├── VulnReport.svelte       # Vulnerability scan results
│   │   │   │   ├── StatusBadge.svelte      # Lane status indicator
│   │   │   │   └── ApprovalBar.svelte      # Accept/reject agent actions
│   │   │   │
│   │   │   └── types.ts               # Shared message types (extension ↔ webview)
│   │   │
│   │   └── styles/
│   │       └── global.css              # VS Code theme-aware styles
│   │
│   └── index.html                      # Webview HTML shell
│
├── assets/
│   └── icons/
│       ├── logo.svg                    # Extension icon
│       ├── lane-active.svg             # Lane status icons
│       ├── lane-attention.svg
│       ├── lane-idle.svg
│       ├── lane-pr-ready.svg
│       └── agent-running.svg
│
└── test/
    ├── suite/
    │   ├── git-service.test.ts
    │   ├── lane-manager.test.ts
    │   ├── agent-session.test.ts
    │   ├── pr-service.test.ts
    │   └── event-bus.test.ts
    └── runTest.ts                      # VS Code test runner entry
```

---

## Task 1: Project Scaffold & Build System

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `esbuild.config.mjs`
- Create: `.vscodeignore`
- Create: `src/extension.ts`
- Create: `src/constants.ts`
- Create: `webview-ui/package.json`
- Create: `webview-ui/vite.config.ts`
- Create: `webview-ui/tsconfig.json`
- Create: `webview-ui/index.html`
- Create: `webview-ui/src/main.ts`
- Create: `webview-ui/src/App.svelte`

- [ ] **Step 1: Initialize git repo**

```bash
cd "/Users/blackcat/Desktop/extension for multi PR agentic capabilities"
git init
```

- [ ] **Step 2: Create package.json with full extension manifest**

```json
{
  "name": "claude-multi-pr",
  "displayName": "Claude Multi-PR Agent",
  "description": "Parallel multi-branch development with Claude AI agents",
  "version": "0.1.0",
  "publisher": "claude-multi-pr",
  "license": "MIT",
  "engines": { "vscode": "^1.90.0" },
  "categories": ["AI", "Other"],
  "activationEvents": ["onStartupFinished"],
  "main": "./dist/extension.js",
  "contributes": {
    "commands": [
      { "command": "claudeMultiPr.newLane", "title": "New Branch Lane", "icon": "$(add)", "category": "Claude Multi-PR" },
      { "command": "claudeMultiPr.deleteLane", "title": "Delete Lane", "category": "Claude Multi-PR" },
      { "command": "claudeMultiPr.openLane", "title": "Open Lane", "category": "Claude Multi-PR" },
      { "command": "claudeMultiPr.signIn", "title": "Sign In with Claude", "category": "Claude Multi-PR" },
      { "command": "claudeMultiPr.signOut", "title": "Sign Out", "category": "Claude Multi-PR" },
      { "command": "claudeMultiPr.createPr", "title": "Create Pull Request", "category": "Claude Multi-PR" },
      { "command": "claudeMultiPr.reviewPr", "title": "Review with AI", "category": "Claude Multi-PR" },
      { "command": "claudeMultiPr.scanVulnerabilities", "title": "Scan Vulnerabilities", "category": "Claude Multi-PR" },
      { "command": "claudeMultiPr.generateCommitMessage", "title": "Generate Commit Message", "category": "Claude Multi-PR" },
      { "command": "claudeMultiPr.editRules", "title": "Edit Agent Rules", "category": "Claude Multi-PR" },
      { "command": "claudeMultiPr.stopAgent", "title": "Stop Agent", "category": "Claude Multi-PR" },
      { "command": "claudeMultiPr.approveAction", "title": "Approve Agent Action", "category": "Claude Multi-PR" },
      { "command": "claudeMultiPr.rejectAction", "title": "Reject Agent Action", "category": "Claude Multi-PR" }
    ],
    "viewsContainers": {
      "activitybar": [
        {
          "id": "claude-multi-pr",
          "title": "Claude Multi-PR",
          "icon": "assets/icons/logo.svg"
        }
      ]
    },
    "views": {
      "claude-multi-pr": [
        {
          "id": "claudeMultiPr.lanes",
          "name": "Branch Lanes",
          "type": "tree"
        }
      ]
    },
    "menus": {
      "view/title": [
        { "command": "claudeMultiPr.newLane", "when": "view == claudeMultiPr.lanes", "group": "navigation" },
        { "command": "claudeMultiPr.signIn", "when": "view == claudeMultiPr.lanes && !claudeMultiPr.isSignedIn", "group": "navigation" }
      ],
      "view/item/context": [
        { "command": "claudeMultiPr.openLane", "when": "viewItem == lane", "group": "inline" },
        { "command": "claudeMultiPr.createPr", "when": "viewItem == lane" },
        { "command": "claudeMultiPr.reviewPr", "when": "viewItem == lane" },
        { "command": "claudeMultiPr.scanVulnerabilities", "when": "viewItem == lane" },
        { "command": "claudeMultiPr.deleteLane", "when": "viewItem == lane" },
        { "command": "claudeMultiPr.stopAgent", "when": "viewItem == lane" }
      ]
    },
    "configuration": {
      "title": "Claude Multi-PR",
      "properties": {
        "claudeMultiPr.worktreeDir": {
          "type": "string",
          "default": ".worktrees",
          "description": "Directory for git worktrees (relative to repo root)"
        },
        "claudeMultiPr.approvalMode": {
          "type": "string",
          "enum": ["manual", "auto", "auto-safe"],
          "default": "manual",
          "description": "Agent action approval mode"
        },
        "claudeMultiPr.maxParallelAgents": {
          "type": "number",
          "default": 3,
          "description": "Maximum parallel agent sessions"
        },
        "claudeMultiPr.githubToken": {
          "type": "string",
          "default": "",
          "description": "GitHub personal access token for PR operations"
        }
      }
    },
    "authentication": [
      {
        "id": "claude",
        "label": "Claude AI"
      }
    ]
  },
  "scripts": {
    "vscode:prepublish": "npm run build",
    "build": "npm run build:webview && npm run build:ext",
    "build:ext": "node esbuild.config.mjs --production",
    "build:webview": "cd webview-ui && npm run build",
    "watch": "node esbuild.config.mjs --watch",
    "watch:webview": "cd webview-ui && npm run dev",
    "lint": "eslint src/",
    "test": "node ./test/runTest.ts",
    "package": "vsce package"
  },
  "dependencies": {
    "@anthropic-ai/sdk": "^0.39.0",
    "@octokit/rest": "^21.0.0",
    "simple-git": "^3.27.0"
  },
  "devDependencies": {
    "@types/vscode": "^1.90.0",
    "@types/node": "^20.0.0",
    "esbuild": "^0.24.0",
    "typescript": "^5.7.0",
    "@vscode/test-electron": "^2.4.0",
    "@vscode/vsce": "^3.0.0",
    "eslint": "^9.0.0"
  }
}
```

- [ ] **Step 3: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "module": "Node16",
    "target": "ES2022",
    "lib": ["ES2022"],
    "moduleResolution": "Node16",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "webview-ui", "test"]
}
```

- [ ] **Step 4: Create esbuild.config.mjs**

```javascript
import * as esbuild from "esbuild";

const production = process.argv.includes("--production");
const watch = process.argv.includes("--watch");

const ctx = await esbuild.context({
  entryPoints: ["src/extension.ts"],
  bundle: true,
  format: "cjs",
  minify: production,
  sourcemap: !production,
  sourcesContent: false,
  platform: "node",
  outfile: "dist/extension.js",
  external: ["vscode"],
  logLevel: "info",
});

if (watch) {
  await ctx.watch();
} else {
  await ctx.rebuild();
  await ctx.dispose();
}
```

- [ ] **Step 5: Create .vscodeignore**

```
.vscode/**
src/**
webview-ui/src/**
webview-ui/node_modules/**
node_modules/**
test/**
docs/**
.gitignore
tsconfig.json
esbuild.config.mjs
**/*.map
```

- [ ] **Step 6: Create src/constants.ts**

```typescript
export const EXTENSION_ID = "claudeMultiPr";
export const AUTH_PROVIDER_ID = "claude";
export const AUTH_PROVIDER_LABEL = "Claude AI";

export const COMMANDS = {
  NEW_LANE: `${EXTENSION_ID}.newLane`,
  DELETE_LANE: `${EXTENSION_ID}.deleteLane`,
  OPEN_LANE: `${EXTENSION_ID}.openLane`,
  SIGN_IN: `${EXTENSION_ID}.signIn`,
  SIGN_OUT: `${EXTENSION_ID}.signOut`,
  CREATE_PR: `${EXTENSION_ID}.createPr`,
  REVIEW_PR: `${EXTENSION_ID}.reviewPr`,
  SCAN_VULNERABILITIES: `${EXTENSION_ID}.scanVulnerabilities`,
  GENERATE_COMMIT: `${EXTENSION_ID}.generateCommitMessage`,
  EDIT_RULES: `${EXTENSION_ID}.editRules`,
  STOP_AGENT: `${EXTENSION_ID}.stopAgent`,
  APPROVE_ACTION: `${EXTENSION_ID}.approveAction`,
  REJECT_ACTION: `${EXTENSION_ID}.rejectAction`,
} as const;

export const VIEWS = {
  LANES: `${EXTENSION_ID}.lanes`,
} as const;

export const CONFIG = {
  WORKTREE_DIR: `${EXTENSION_ID}.worktreeDir`,
  APPROVAL_MODE: `${EXTENSION_ID}.approvalMode`,
  MAX_PARALLEL_AGENTS: `${EXTENSION_ID}.maxParallelAgents`,
  GITHUB_TOKEN: `${EXTENSION_ID}.githubToken`,
} as const;

export const CONTEXT = {
  IS_SIGNED_IN: `${EXTENSION_ID}.isSignedIn`,
  ACTIVE_LANES_COUNT: `${EXTENSION_ID}.activeLanesCount`,
} as const;
```

- [ ] **Step 7: Create src/extension.ts (minimal activation)**

```typescript
import * as vscode from "vscode";
import { EXTENSION_ID } from "./constants";

export function activate(context: vscode.ExtensionContext): void {
  const outputChannel = vscode.window.createOutputChannel("Claude Multi-PR");
  outputChannel.appendLine("Claude Multi-PR extension activating...");

  // Services will be wired here in subsequent tasks
  outputChannel.appendLine("Claude Multi-PR extension activated.");
}

export function deactivate(): void {
  // Cleanup will be added as services are built
}
```

- [ ] **Step 8: Create webview-ui/package.json**

```json
{
  "name": "claude-multi-pr-webview",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "@anthropic-ai/sdk": "^0.39.0"
  },
  "devDependencies": {
    "@sveltejs/vite-plugin-svelte": "^4.0.0",
    "@tsconfig/svelte": "^5.0.0",
    "svelte": "^5.0.0",
    "svelte-check": "^4.0.0",
    "typescript": "^5.7.0",
    "vite": "^6.0.0"
  }
}
```

- [ ] **Step 9: Create webview-ui/vite.config.ts**

```typescript
import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

export default defineConfig({
  plugins: [svelte()],
  build: {
    outDir: "build",
    rollupOptions: {
      output: {
        entryFileNames: "assets/[name].js",
        chunkFileNames: "assets/[name].js",
        assetFileNames: "assets/[name].[ext]",
      },
    },
  },
});
```

- [ ] **Step 10: Create webview-ui/tsconfig.json**

```json
{
  "extends": "@tsconfig/svelte/tsconfig.json",
  "compilerOptions": {
    "target": "ESNext",
    "useDefineForClassFields": true,
    "module": "ESNext",
    "resolveJsonModule": true,
    "allowJs": true,
    "checkJs": true,
    "isolatedModules": true
  },
  "include": ["src/**/*.ts", "src/**/*.svelte"],
  "references": [{ "path": "./tsconfig.node.json" }]
}
```

- [ ] **Step 11: Create webview-ui/index.html**

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Claude Multi-PR</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 12: Create webview-ui/src/main.ts**

```typescript
import { mount } from "svelte";
import App from "./App.svelte";

const app = mount(App, { target: document.getElementById("app")! });

export default app;
```

- [ ] **Step 13: Create webview-ui/src/App.svelte**

```svelte
<script lang="ts">
  let message = $state("Claude Multi-PR Agent - Ready");
</script>

<main>
  <h2>{message}</h2>
  <p>Select a branch lane from the sidebar to get started.</p>
</main>

<style>
  main {
    padding: 1rem;
    color: var(--vscode-foreground);
    font-family: var(--vscode-font-family);
  }
</style>
```

- [ ] **Step 14: Create .gitignore**

```
node_modules/
dist/
webview-ui/build/
webview-ui/node_modules/
*.vsix
.worktrees/
```

- [ ] **Step 15: Install dependencies and verify build**

```bash
npm install
cd webview-ui && npm install && cd ..
npm run build:ext
```
Expected: Build succeeds, `dist/extension.js` created.

- [ ] **Step 16: Commit scaffold**

```bash
git add -A
git commit -m "feat: initial project scaffold with extension manifest and build system"
```

---

## Task 2: Event Bus & Utilities

**Files:**
- Create: `src/events/events.ts`
- Create: `src/events/event-bus.ts`
- Create: `src/utils/logger.ts`
- Create: `src/utils/disposable.ts`
- Test: `test/suite/event-bus.test.ts`

- [ ] **Step 1: Create src/utils/disposable.ts**

```typescript
import * as vscode from "vscode";

export abstract class Disposable implements vscode.Disposable {
  private disposables: vscode.Disposable[] = [];

  protected register<T extends vscode.Disposable>(disposable: T): T {
    this.disposables.push(disposable);
    return disposable;
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
  }
}
```

- [ ] **Step 2: Create src/utils/logger.ts**

```typescript
import * as vscode from "vscode";

let channel: vscode.OutputChannel | undefined;

export function initLogger(outputChannel: vscode.OutputChannel): void {
  channel = outputChannel;
}

export function log(message: string): void {
  const timestamp = new Date().toISOString();
  channel?.appendLine(`[${timestamp}] ${message}`);
}

export function logError(message: string, error?: unknown): void {
  const errMsg = error instanceof Error ? error.message : String(error ?? "");
  log(`ERROR: ${message}${errMsg ? ` - ${errMsg}` : ""}`);
}
```

- [ ] **Step 3: Create src/events/events.ts**

```typescript
export interface LaneCreatedEvent {
  laneId: string;
  branchName: string;
  worktreePath: string;
}

export interface LaneDeletedEvent {
  laneId: string;
}

export interface LaneStatusChangedEvent {
  laneId: string;
  status: "idle" | "agent-running" | "needs-attention" | "pr-ready" | "error";
}

export interface AgentMessageEvent {
  laneId: string;
  role: "user" | "assistant" | "system";
  content: string;
  streaming: boolean;
}

export interface AgentApprovalRequestEvent {
  laneId: string;
  requestId: string;
  action: string;
  description: string;
}

export interface PrCreatedEvent {
  laneId: string;
  prUrl: string;
  prNumber: number;
}

export interface ExtensionEvents {
  "lane:created": LaneCreatedEvent;
  "lane:deleted": LaneDeletedEvent;
  "lane:statusChanged": LaneStatusChangedEvent;
  "agent:message": AgentMessageEvent;
  "agent:approvalRequest": AgentApprovalRequestEvent;
  "pr:created": PrCreatedEvent;
}
```

- [ ] **Step 4: Create src/events/event-bus.ts**

```typescript
import { Disposable } from "../utils/disposable";
import type { ExtensionEvents } from "./events";
import * as vscode from "vscode";

type Listener<T> = (event: T) => void;

export class EventBus extends Disposable {
  private emitters = new Map<string, vscode.EventEmitter<unknown>>();

  on<K extends keyof ExtensionEvents>(
    event: K,
    listener: Listener<ExtensionEvents[K]>
  ): vscode.Disposable {
    const emitter = this.getOrCreateEmitter(event);
    return emitter.event(listener as Listener<unknown>);
  }

  emit<K extends keyof ExtensionEvents>(
    event: K,
    data: ExtensionEvents[K]
  ): void {
    const emitter = this.emitters.get(event);
    emitter?.fire(data);
  }

  private getOrCreateEmitter(event: string): vscode.EventEmitter<unknown> {
    let emitter = this.emitters.get(event);
    if (!emitter) {
      emitter = new vscode.EventEmitter<unknown>();
      this.emitters.set(event, emitter);
      this.register(emitter);
    }
    return emitter;
  }

  dispose(): void {
    this.emitters.clear();
    super.dispose();
  }
}
```

- [ ] **Step 5: Commit**

```bash
git add src/events/ src/utils/
git commit -m "feat: add event bus and utility classes"
```

---

## Task 3: Claude OAuth Authentication Provider

**Files:**
- Create: `src/auth/auth-session.ts`
- Create: `src/auth/claude-auth-provider.ts`

- [ ] **Step 1: Create src/auth/auth-session.ts**

```typescript
import * as vscode from "vscode";

export interface ClaudeTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type: string;
}

export function createSession(
  token: string,
  account: { id: string; label: string }
): vscode.AuthenticationSession {
  return {
    id: crypto.randomUUID(),
    accessToken: token,
    account,
    scopes: ["claude-api"],
  };
}
```

- [ ] **Step 2: Create src/auth/claude-auth-provider.ts**

```typescript
import * as vscode from "vscode";
import { AUTH_PROVIDER_ID, AUTH_PROVIDER_LABEL, CONTEXT } from "../constants";
import { createSession } from "./auth-session";
import { log, logError } from "../utils/logger";

const SECRET_KEY = "claude-multi-pr.apiKey";

export class ClaudeAuthProvider
  implements vscode.AuthenticationProvider, vscode.Disposable
{
  private sessionChangeEmitter =
    new vscode.EventEmitter<vscode.AuthenticationProviderAuthenticationSessionsChangeEvent>();
  private disposables: vscode.Disposable[] = [];
  private currentSession: vscode.AuthenticationSession | undefined;

  readonly onDidChangeSessions = this.sessionChangeEmitter.event;

  constructor(private readonly context: vscode.ExtensionContext) {
    this.disposables.push(
      vscode.authentication.registerAuthenticationProvider(
        AUTH_PROVIDER_ID,
        AUTH_PROVIDER_LABEL,
        this,
        { supportsMultipleAccounts: false }
      )
    );
  }

  async getSessions(
    scopes?: readonly string[]
  ): Promise<vscode.AuthenticationSession[]> {
    const stored = await this.context.secrets.get(SECRET_KEY);
    if (!stored) {
      await vscode.commands.executeCommand("setContext", CONTEXT.IS_SIGNED_IN, false);
      return [];
    }

    if (!this.currentSession) {
      this.currentSession = createSession(stored, {
        id: "claude-user",
        label: "Claude API User",
      });
    }

    await vscode.commands.executeCommand("setContext", CONTEXT.IS_SIGNED_IN, true);
    return [this.currentSession];
  }

  async createSession(
    scopes: readonly string[]
  ): Promise<vscode.AuthenticationSession> {
    const apiKey = await vscode.window.showInputBox({
      prompt: "Enter your Claude API key (starts with sk-ant-)",
      password: true,
      placeHolder: "sk-ant-...",
      validateInput: (value) => {
        if (!value || !value.startsWith("sk-ant-")) {
          return "API key must start with sk-ant-";
        }
        return undefined;
      },
    });

    if (!apiKey) {
      throw new Error("Authentication cancelled");
    }

    await this.context.secrets.store(SECRET_KEY, apiKey);
    log("Claude API key stored successfully");

    this.currentSession = createSession(apiKey, {
      id: "claude-user",
      label: "Claude API User",
    });

    this.sessionChangeEmitter.fire({
      added: [this.currentSession],
      removed: [],
      changed: [],
    });

    await vscode.commands.executeCommand("setContext", CONTEXT.IS_SIGNED_IN, true);
    return this.currentSession;
  }

  async removeSession(sessionId: string): Promise<void> {
    const removed = this.currentSession;
    this.currentSession = undefined;
    await this.context.secrets.delete(SECRET_KEY);
    await vscode.commands.executeCommand("setContext", CONTEXT.IS_SIGNED_IN, false);

    if (removed) {
      this.sessionChangeEmitter.fire({
        added: [],
        removed: [removed],
        changed: [],
      });
    }
    log("Claude session removed");
  }

  async getToken(): Promise<string | undefined> {
    const sessions = await this.getSessions();
    return sessions[0]?.accessToken;
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.sessionChangeEmitter.dispose();
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add src/auth/
git commit -m "feat: add Claude authentication provider with API key storage"
```

---

## Task 4: Git Service & Worktree Manager

**Files:**
- Create: `src/git/types.ts`
- Create: `src/git/git-service.ts`
- Create: `src/git/worktree-manager.ts`
- Test: `test/suite/git-service.test.ts`

- [ ] **Step 1: Create src/git/types.ts**

```typescript
export interface WorktreeInfo {
  path: string;
  branch: string;
  head: string;
  isMain: boolean;
}

export interface BranchStatus {
  name: string;
  current: boolean;
  commit: string;
  tracking?: string;
  ahead: number;
  behind: number;
}

export interface CommitInfo {
  hash: string;
  message: string;
  author: string;
  date: string;
}

export interface DiffSummary {
  changed: number;
  insertions: number;
  deletions: number;
  files: Array<{
    file: string;
    changes: number;
    insertions: number;
    deletions: number;
  }>;
}
```

- [ ] **Step 2: Create src/git/git-service.ts**

```typescript
import simpleGit, { SimpleGit } from "simple-git";
import * as path from "path";
import { log, logError } from "../utils/logger";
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

  async createBranch(name: string, startPoint?: string): Promise<void> {
    const args = startPoint ? [name, startPoint] : [name];
    await this.git.branch(args);
    log(`Branch created: ${name}`);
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
        changes: f.changes,
        insertions: f.insertions,
        deletions: f.deletions,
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
```

- [ ] **Step 3: Create src/git/worktree-manager.ts**

```typescript
import simpleGit, { SimpleGit } from "simple-git";
import * as vscode from "vscode";
import * as path from "path";
import * as fs from "fs";
import { log, logError } from "../utils/logger";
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

    // Create new branch and worktree in one command
    await this.git.raw([
      "worktree",
      "add",
      "-b",
      branchName,
      worktreePath,
      "HEAD",
    ]);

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
    // Also delete the branch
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
```

- [ ] **Step 4: Commit**

```bash
git add src/git/
git commit -m "feat: add git service and worktree manager for branch isolation"
```

---

## Task 5: Lane Manager (Core Orchestrator)

**Files:**
- Create: `src/lanes/types.ts`
- Create: `src/lanes/lane-state.ts`
- Create: `src/lanes/lane-manager.ts`

- [ ] **Step 1: Create src/lanes/types.ts**

```typescript
export type LaneStatus =
  | "idle"
  | "agent-running"
  | "needs-attention"
  | "pr-ready"
  | "error";

export interface Lane {
  id: string;
  branchName: string;
  worktreePath: string;
  status: LaneStatus;
  description: string;
  createdAt: number;
  agentSessionId?: string;
  prNumber?: number;
  prUrl?: string;
}

export interface LaneConfig {
  branchName: string;
  description: string;
  baseBranch?: string;
}
```

- [ ] **Step 2: Create src/lanes/lane-state.ts**

```typescript
import type { LaneStatus } from "./types";

const VALID_TRANSITIONS: Record<LaneStatus, LaneStatus[]> = {
  idle: ["agent-running", "error"],
  "agent-running": ["idle", "needs-attention", "pr-ready", "error"],
  "needs-attention": ["agent-running", "idle", "error"],
  "pr-ready": ["idle", "agent-running", "error"],
  error: ["idle", "agent-running"],
};

export function canTransition(from: LaneStatus, to: LaneStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}
```

- [ ] **Step 3: Create src/lanes/lane-manager.ts**

```typescript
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
    const worktreeInfo = await this.worktreeManager.createWorktree(
      config.branchName
    );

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

  updateLaneStatus(laneId: string, status: LaneStatus): void {
    const lane = this.lanes.get(laneId);
    if (!lane) {
      throw new Error(`Lane not found: ${laneId}`);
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
```

- [ ] **Step 4: Commit**

```bash
git add src/lanes/
git commit -m "feat: add lane manager with worktree-backed branch isolation"
```

---

## Task 6: Claude Agent Session & Tool Executor

**Files:**
- Create: `src/agents/types.ts`
- Create: `src/agents/rules-loader.ts`
- Create: `src/agents/tool-executor.ts`
- Create: `src/agents/agent-session.ts`
- Create: `src/agents/agent-manager.ts`

- [ ] **Step 1: Create src/agents/types.ts**

```typescript
export type AgentState =
  | "idle"
  | "thinking"
  | "executing"
  | "waiting-approval"
  | "error";

export interface AgentMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
  toolCalls?: ToolCall[];
}

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
  result?: string;
  approved?: boolean;
}

export interface AgentConfig {
  laneId: string;
  branchName: string;
  worktreePath: string;
  apiKey: string;
  approvalMode: "manual" | "auto" | "auto-safe";
  systemPrompt: string;
}
```

- [ ] **Step 2: Create src/agents/rules-loader.ts**

```typescript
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
- Search code with grep/ripgrep
- Create git commits
- You are working in an isolated git worktree. Changes here do not affect other branches.

## Guidelines
- Write clean, tested code
- Follow existing project patterns
- Make small, focused commits
- Flag security concerns immediately
- Ask for approval before destructive operations`;
}
```

- [ ] **Step 3: Create src/agents/tool-executor.ts**

```typescript
import * as vscode from "vscode";
import * as fs from "fs";
import * as path from "path";
import { exec } from "child_process";
import { promisify } from "util";
import { log, logError } from "../utils/logger";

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
          return this.searchFiles(
            input.pattern as string,
            input.glob as string | undefined
          );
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

  private readFile(filePath: string): string {
    const absolute = path.resolve(this.worktreePath, filePath);
    this.validatePath(absolute);
    return fs.readFileSync(absolute, "utf-8");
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

  private async searchFiles(
    pattern: string,
    glob?: string
  ): Promise<string> {
    const globArg = glob ? `--glob '${glob}'` : "";
    try {
      const { stdout } = await execAsync(
        `grep -rn "${pattern}" ${globArg} .`,
        { cwd: this.worktreePath, maxBuffer: 1024 * 1024 }
      );
      return stdout || "No matches found.";
    } catch {
      return "No matches found.";
    }
  }

  private listFiles(dirPath?: string): string {
    const absolute = path.resolve(this.worktreePath, dirPath ?? ".");
    this.validatePath(absolute);
    const entries = fs.readdirSync(absolute, { withFileTypes: true });
    return entries
      .map((e) => `${e.isDirectory() ? "d" : "f"} ${e.name}`)
      .join("\n");
  }

  private validatePath(absolute: string): void {
    const resolved = path.resolve(absolute);
    if (!resolved.startsWith(this.worktreePath)) {
      throw new Error("Path traversal blocked: path is outside worktree");
    }
  }
}
```

- [ ] **Step 4: Create src/agents/agent-session.ts**

```typescript
import Anthropic from "@anthropic-ai/sdk";
import { ToolExecutor, AGENT_TOOLS } from "./tool-executor";
import { EventBus } from "../events/event-bus";
import { log, logError } from "../utils/logger";
import type { AgentConfig, AgentMessage, AgentState, ToolCall } from "./types";

export class AgentSession {
  private client: Anthropic;
  private toolExecutor: ToolExecutor;
  private messages: AgentMessage[] = [];
  private conversationHistory: Anthropic.MessageParam[] = [];
  private state: AgentState = "idle";
  private abortController?: AbortController;
  private pendingApproval?: {
    resolve: (approved: boolean) => void;
    toolCall: ToolCall;
  };

  constructor(
    private readonly config: AgentConfig,
    private readonly eventBus: EventBus
  ) {
    this.client = new Anthropic({ apiKey: config.apiKey });
    this.toolExecutor = new ToolExecutor(config.worktreePath);
  }

  async sendMessage(userMessage: string): Promise<void> {
    this.addMessage("user", userMessage);
    this.conversationHistory.push({ role: "user", content: userMessage });

    this.setState("thinking");
    this.abortController = new AbortController();

    try {
      await this.runAgentLoop();
    } catch (error) {
      if ((error as Error).name === "AbortError") {
        this.addMessage("system", "Agent stopped by user.");
      } else {
        logError("Agent error", error);
        this.addMessage("system", `Error: ${(error as Error).message}`);
        this.setState("error");
        return;
      }
    }

    this.setState("idle");
  }

  private async runAgentLoop(): Promise<void> {
    while (true) {
      this.abortController?.signal.throwIfAborted();

      const response = await this.client.messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 8096,
        system: this.config.systemPrompt,
        messages: this.conversationHistory,
        tools: AGENT_TOOLS as Anthropic.Tool[],
      });

      // Collect text and tool use blocks
      let textContent = "";
      const toolUses: Array<{ id: string; name: string; input: Record<string, unknown> }> = [];

      for (const block of response.content) {
        if (block.type === "text") {
          textContent += block.text;
        } else if (block.type === "tool_use") {
          toolUses.push({
            id: block.id,
            name: block.name,
            input: block.input as Record<string, unknown>,
          });
        }
      }

      if (textContent) {
        this.addMessage("assistant", textContent);
      }

      // Add assistant turn to history
      this.conversationHistory.push({ role: "assistant", content: response.content });

      // If no tool calls, we're done
      if (toolUses.length === 0 || response.stop_reason === "end_turn") {
        break;
      }

      // Execute tools
      this.setState("executing");
      const toolResults: Anthropic.ToolResultBlockParam[] = [];

      for (const tool of toolUses) {
        const approved = await this.requestApproval(tool);
        if (!approved) {
          toolResults.push({
            type: "tool_result",
            tool_use_id: tool.id,
            content: "Tool call rejected by user.",
            is_error: true,
          });
          continue;
        }

        const result = await this.toolExecutor.execute(tool.name, tool.input);
        toolResults.push({
          type: "tool_result",
          tool_use_id: tool.id,
          content: result,
        });
      }

      this.conversationHistory.push({ role: "user", content: toolResults });
      this.setState("thinking");
    }
  }

  private async requestApproval(tool: {
    id: string;
    name: string;
    input: Record<string, unknown>;
  }): Promise<boolean> {
    if (this.config.approvalMode === "auto") {
      return true;
    }

    // auto-safe: approve read-only, ask for writes
    if (this.config.approvalMode === "auto-safe") {
      if (tool.name === "read_file" || tool.name === "search_files" || tool.name === "list_files") {
        return true;
      }
    }

    // Manual approval
    this.setState("waiting-approval");
    const toolCall: ToolCall = {
      id: tool.id,
      name: tool.name,
      input: tool.input,
    };

    this.eventBus.emit("agent:approvalRequest", {
      laneId: this.config.laneId,
      requestId: tool.id,
      action: tool.name,
      description: JSON.stringify(tool.input, null, 2),
    });

    return new Promise((resolve) => {
      this.pendingApproval = { resolve, toolCall };
    });
  }

  resolveApproval(approved: boolean): void {
    this.pendingApproval?.resolve(approved);
    this.pendingApproval = undefined;
  }

  stop(): void {
    this.abortController?.abort();
    if (this.pendingApproval) {
      this.pendingApproval.resolve(false);
      this.pendingApproval = undefined;
    }
  }

  getMessages(): AgentMessage[] {
    return [...this.messages];
  }

  getState(): AgentState {
    return this.state;
  }

  private setState(state: AgentState): void {
    this.state = state;
    this.eventBus.emit("lane:statusChanged", {
      laneId: this.config.laneId,
      status: state === "waiting-approval" ? "needs-attention" : state === "idle" ? "idle" : "agent-running",
    });
  }

  private addMessage(role: "user" | "assistant" | "system", content: string): void {
    const msg: AgentMessage = {
      id: crypto.randomUUID(),
      role,
      content,
      timestamp: Date.now(),
    };
    this.messages.push(msg);
    this.eventBus.emit("agent:message", {
      laneId: this.config.laneId,
      role,
      content,
      streaming: false,
    });
  }
}
```

- [ ] **Step 5: Create src/agents/agent-manager.ts**

```typescript
import * as vscode from "vscode";
import { Disposable } from "../utils/disposable";
import { EventBus } from "../events/event-bus";
import { AgentSession } from "./agent-session";
import { getSystemPrompt } from "./rules-loader";
import { log, logError } from "../utils/logger";
import { CONFIG } from "../constants";
import type { AgentConfig } from "./types";

export class AgentManager extends Disposable {
  private sessions = new Map<string, AgentSession>();

  constructor(private readonly eventBus: EventBus) {
    super();
  }

  createSession(
    laneId: string,
    branchName: string,
    worktreePath: string,
    apiKey: string
  ): AgentSession {
    if (this.sessions.has(laneId)) {
      throw new Error(`Agent session already exists for lane ${laneId}`);
    }

    const maxAgents =
      vscode.workspace
        .getConfiguration()
        .get<number>(CONFIG.MAX_PARALLEL_AGENTS) ?? 3;

    if (this.sessions.size >= maxAgents) {
      throw new Error(
        `Maximum parallel agents reached (${maxAgents}). Stop an existing agent first.`
      );
    }

    const approvalMode =
      vscode.workspace
        .getConfiguration()
        .get<"manual" | "auto" | "auto-safe">(CONFIG.APPROVAL_MODE) ?? "manual";

    const config: AgentConfig = {
      laneId,
      branchName,
      worktreePath,
      apiKey,
      approvalMode,
      systemPrompt: getSystemPrompt(worktreePath, branchName),
    };

    const session = new AgentSession(config, this.eventBus);
    this.sessions.set(laneId, session);
    log(`Agent session created for lane ${laneId}`);
    return session;
  }

  getSession(laneId: string): AgentSession | undefined {
    return this.sessions.get(laneId);
  }

  stopSession(laneId: string): void {
    const session = this.sessions.get(laneId);
    if (session) {
      session.stop();
      this.sessions.delete(laneId);
      log(`Agent session stopped for lane ${laneId}`);
    }
  }

  stopAll(): void {
    for (const [id, session] of this.sessions) {
      session.stop();
    }
    this.sessions.clear();
  }

  getActiveCount(): number {
    return this.sessions.size;
  }

  dispose(): void {
    this.stopAll();
    super.dispose();
  }
}
```

- [ ] **Step 6: Commit**

```bash
git add src/agents/
git commit -m "feat: add Claude agent sessions with tool execution and approval workflow"
```

---

## Task 7: PR Service, AI Reviewer & Vulnerability Scanner

**Files:**
- Create: `src/pr/types.ts`
- Create: `src/pr/pr-service.ts`
- Create: `src/pr/pr-reviewer.ts`
- Create: `src/pr/vulnerability-scanner.ts`

- [ ] **Step 1: Create src/pr/types.ts**

```typescript
export interface PullRequestInfo {
  number: number;
  url: string;
  title: string;
  body: string;
  branch: string;
  baseBranch: string;
  state: "open" | "closed" | "merged";
}

export interface ReviewResult {
  summary: string;
  issues: ReviewIssue[];
  approved: boolean;
}

export interface ReviewIssue {
  severity: "critical" | "warning" | "suggestion";
  file: string;
  line?: number;
  message: string;
  category: "security" | "logic" | "style" | "performance" | "testing";
}

export interface ScanResult {
  vulnerabilities: Vulnerability[];
  score: number; // 0-100, higher = safer
  scanDate: string;
}

export interface Vulnerability {
  severity: "critical" | "high" | "medium" | "low";
  type: string;
  file: string;
  line?: number;
  description: string;
  recommendation: string;
}
```

- [ ] **Step 2: Create src/pr/pr-service.ts**

```typescript
import { Octokit } from "@octokit/rest";
import Anthropic from "@anthropic-ai/sdk";
import * as vscode from "vscode";
import { GitService } from "../git/git-service";
import { log, logError } from "../utils/logger";
import { CONFIG } from "../constants";
import type { PullRequestInfo } from "./types";

export class PrService {
  private octokit: Octokit | undefined;

  constructor(private readonly gitService: GitService) {
    this.initOctokit();
  }

  private initOctokit(): void {
    const token = vscode.workspace
      .getConfiguration()
      .get<string>(CONFIG.GITHUB_TOKEN);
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

    // Push the branch
    await this.gitService.push(worktreePath, branchName);

    // Generate PR title and body with Claude
    const diff = await this.gitService.getDiff(worktreePath);
    const commits = await this.gitService.getLog(worktreePath);
    const { title, body } = await this.generatePrDescription(
      diff,
      commits.map((c) => c.message),
      claudeApiKey
    );

    // Get owner/repo from remote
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

    return {
      title: commitMessages[0] ?? "Update",
      body: text,
    };
  }

  async generateCommitMessage(
    worktreePath: string,
    apiKey: string
  ): Promise<string> {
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
    // Handle SSH and HTTPS URLs
    const match = url.match(/[:/]([^/]+)\/([^/.]+)(?:\.git)?$/);
    if (!match) {
      throw new Error(`Could not parse remote URL: ${url}`);
    }

    return { owner: match[1], repo: match[2] };
  }
}
```

- [ ] **Step 3: Create src/pr/pr-reviewer.ts**

```typescript
import Anthropic from "@anthropic-ai/sdk";
import { GitService } from "../git/git-service";
import { log } from "../utils/logger";
import type { ReviewResult, ReviewIssue } from "./types";

export class PrReviewer {
  constructor(private readonly gitService: GitService) {}

  async reviewChanges(
    worktreePath: string,
    apiKey: string
  ): Promise<ReviewResult> {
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
  "approved": true/false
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
```

- [ ] **Step 4: Create src/pr/vulnerability-scanner.ts**

```typescript
import Anthropic from "@anthropic-ai/sdk";
import * as fs from "fs";
import * as path from "path";
import { log } from "../utils/logger";
import type { ScanResult, Vulnerability } from "./types";

const SCAN_EXTENSIONS = [
  ".ts", ".js", ".tsx", ".jsx", ".py", ".go", ".rs",
  ".java", ".rb", ".php", ".sql", ".sh", ".yaml", ".yml",
  ".json", ".env", ".toml", ".ini", ".cfg",
];

export class VulnerabilityScanner {
  async scan(worktreePath: string, apiKey: string): Promise<ScanResult> {
    const files = this.collectFiles(worktreePath);
    const fileContents = files
      .map((f) => {
        const content = fs.readFileSync(f, "utf-8");
        const relative = path.relative(worktreePath, f);
        return `--- ${relative} ---\n${content}`;
      })
      .join("\n\n");

    const truncated =
      fileContents.length > 30000
        ? fileContents.slice(0, 30000) + "\n... (truncated)"
        : fileContents;

    const client = new Anthropic({ apiKey });

    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      messages: [
        {
          role: "user",
          content: `You are a security auditor. Scan these files for vulnerabilities across ALL angles:

1. **Injection**: SQL injection, command injection, LDAP injection, XPath injection
2. **XSS**: Reflected, stored, DOM-based cross-site scripting
3. **Auth**: Broken authentication, session management, insecure tokens
4. **Secrets**: Hardcoded passwords, API keys, tokens, connection strings
5. **Dependencies**: Known vulnerable patterns, insecure imports
6. **Data exposure**: Sensitive data in logs, error messages, responses
7. **SSRF**: Server-side request forgery, unrestricted redirects
8. **Path traversal**: Directory traversal, file inclusion
9. **Crypto**: Weak algorithms, insecure random, missing encryption
10. **Config**: Debug mode, verbose errors, insecure defaults

Files:
${truncated}

Respond in JSON:
{
  "vulnerabilities": [
    {
      "severity": "critical|high|medium|low",
      "type": "category name",
      "file": "filename",
      "line": 42,
      "description": "what's wrong",
      "recommendation": "how to fix"
    }
  ],
  "score": 85
}`,
        },
      ],
    });

    const text = response.content[0].type === "text" ? response.content[0].text : "";

    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        log(`Vulnerability scan: score ${parsed.score}, ${parsed.vulnerabilities?.length ?? 0} issues`);
        return { ...parsed, scanDate: new Date().toISOString() };
      }
    } catch {
      // fallback
    }

    return { vulnerabilities: [], score: 100, scanDate: new Date().toISOString() };
  }

  private collectFiles(dir: string, maxFiles = 50): string[] {
    const files: string[] = [];
    this.walk(dir, files, maxFiles);
    return files;
  }

  private walk(dir: string, files: string[], maxFiles: number): void {
    if (files.length >= maxFiles) return;

    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (files.length >= maxFiles) break;
      const full = path.join(dir, entry.name);

      if (entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === "dist") {
        continue;
      }

      if (entry.isDirectory()) {
        this.walk(full, files, maxFiles);
      } else if (SCAN_EXTENSIONS.some((ext) => entry.name.endsWith(ext))) {
        files.push(full);
      }
    }
  }
}
```

- [ ] **Step 5: Commit**

```bash
git add src/pr/
git commit -m "feat: add PR service, AI reviewer, and vulnerability scanner"
```

---

## Task 8: Sidebar TreeView (Lane List)

**Files:**
- Create: `src/views/sidebar/lane-tree-item.ts`
- Create: `src/views/sidebar/lane-tree-provider.ts`
- Create: `assets/icons/logo.svg`
- Create: `assets/icons/lane-active.svg`
- Create: `assets/icons/lane-attention.svg`
- Create: `assets/icons/lane-idle.svg`
- Create: `assets/icons/lane-pr-ready.svg`

- [ ] **Step 1: Create src/views/sidebar/lane-tree-item.ts**

```typescript
import * as vscode from "vscode";
import type { Lane, LaneStatus } from "../../lanes/types";

const STATUS_ICONS: Record<LaneStatus, string> = {
  idle: "circle-outline",
  "agent-running": "sync~spin",
  "needs-attention": "bell",
  "pr-ready": "git-pull-request",
  error: "error",
};

const STATUS_LABELS: Record<LaneStatus, string> = {
  idle: "Idle",
  "agent-running": "Agent Running",
  "needs-attention": "Needs Attention",
  "pr-ready": "PR Ready",
  error: "Error",
};

export class LaneTreeItem extends vscode.TreeItem {
  constructor(public readonly lane: Lane) {
    super(lane.branchName, vscode.TreeItemCollapsibleState.None);

    this.description = `${STATUS_LABELS[lane.status]}${lane.description ? ` - ${lane.description}` : ""}`;
    this.tooltip = new vscode.MarkdownString(
      `**Branch:** ${lane.branchName}\n\n**Status:** ${STATUS_LABELS[lane.status]}\n\n**Path:** ${lane.worktreePath}${lane.prUrl ? `\n\n**PR:** [#${lane.prNumber}](${lane.prUrl})` : ""}`
    );

    this.iconPath = new vscode.ThemeIcon(STATUS_ICONS[lane.status]);
    this.contextValue = "lane";

    this.command = {
      command: "claudeMultiPr.openLane",
      title: "Open Lane",
      arguments: [lane.id],
    };
  }
}
```

- [ ] **Step 2: Create src/views/sidebar/lane-tree-provider.ts**

```typescript
import * as vscode from "vscode";
import { LaneManager } from "../../lanes/lane-manager";
import { EventBus } from "../../events/event-bus";
import { LaneTreeItem } from "./lane-tree-item";

export class LaneTreeProvider
  implements vscode.TreeDataProvider<LaneTreeItem>
{
  private changeEmitter = new vscode.EventEmitter<
    LaneTreeItem | undefined | void
  >();
  readonly onDidChangeTreeData = this.changeEmitter.event;
  private disposables: vscode.Disposable[] = [];

  constructor(
    private readonly laneManager: LaneManager,
    eventBus: EventBus
  ) {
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
```

- [ ] **Step 3: Create SVG icons**

Create `assets/icons/logo.svg`:
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M6 3v18"/>
  <path d="M12 3v18"/>
  <path d="M18 3v18"/>
  <circle cx="6" cy="8" r="2" fill="currentColor"/>
  <circle cx="12" cy="14" r="2" fill="currentColor"/>
  <circle cx="18" cy="10" r="2" fill="currentColor"/>
</svg>
```

- [ ] **Step 4: Commit**

```bash
git add src/views/sidebar/ assets/
git commit -m "feat: add sidebar tree view for branch lanes with status icons"
```

---

## Task 9: Webview Provider & Message Handler

**Files:**
- Create: `src/views/webview/webview-provider.ts`
- Create: `src/views/webview/message-handler.ts`
- Create: `src/views/webview/state-sync.ts`

- [ ] **Step 1: Create src/views/webview/message-handler.ts**

```typescript
export type WebviewMessageType =
  | "sendMessage"
  | "approveAction"
  | "rejectAction"
  | "createPr"
  | "reviewPr"
  | "scanVulnerabilities"
  | "generateCommit"
  | "stopAgent"
  | "requestState";

export interface WebviewMessage {
  type: WebviewMessageType;
  laneId: string;
  payload?: unknown;
}

export type ExtensionMessageType =
  | "agentMessage"
  | "stateUpdate"
  | "approvalRequest"
  | "prCreated"
  | "reviewResult"
  | "scanResult"
  | "error";

export interface ExtensionMessage {
  type: ExtensionMessageType;
  payload: unknown;
}
```

- [ ] **Step 2: Create src/views/webview/state-sync.ts**

```typescript
import * as vscode from "vscode";
import type { Lane } from "../../lanes/types";
import type { AgentMessage } from "../../agents/types";
import type { ExtensionMessage } from "./message-handler";

export function postToWebview(
  panel: vscode.WebviewPanel,
  message: ExtensionMessage
): void {
  panel.webview.postMessage(message);
}

export function sendStateUpdate(
  panel: vscode.WebviewPanel,
  lane: Lane,
  messages: AgentMessage[]
): void {
  postToWebview(panel, {
    type: "stateUpdate",
    payload: { lane, messages },
  });
}
```

- [ ] **Step 3: Create src/views/webview/webview-provider.ts**

```typescript
import * as vscode from "vscode";
import * as path from "path";
import { LaneManager } from "../../lanes/lane-manager";
import { AgentManager } from "../../agents/agent-manager";
import { PrService } from "../../pr/pr-service";
import { PrReviewer } from "../../pr/pr-reviewer";
import { VulnerabilityScanner } from "../../pr/vulnerability-scanner";
import { ClaudeAuthProvider } from "../../auth/claude-auth-provider";
import { EventBus } from "../../events/event-bus";
import { log, logError } from "../../utils/logger";
import { postToWebview, sendStateUpdate } from "./state-sync";
import type { WebviewMessage } from "./message-handler";

export class WebviewProvider {
  private panels = new Map<string, vscode.WebviewPanel>();
  private disposables: vscode.Disposable[] = [];

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly laneManager: LaneManager,
    private readonly agentManager: AgentManager,
    private readonly prService: PrService,
    private readonly prReviewer: PrReviewer,
    private readonly vulnScanner: VulnerabilityScanner,
    private readonly authProvider: ClaudeAuthProvider,
    private readonly eventBus: EventBus
  ) {
    // Listen for agent messages and forward to appropriate panels
    this.disposables.push(
      eventBus.on("agent:message", (event) => {
        const panel = this.panels.get(event.laneId);
        if (panel) {
          postToWebview(panel, {
            type: "agentMessage",
            payload: event,
          });
        }
      }),
      eventBus.on("agent:approvalRequest", (event) => {
        const panel = this.panels.get(event.laneId);
        if (panel) {
          postToWebview(panel, {
            type: "approvalRequest",
            payload: event,
          });
        }
      })
    );
  }

  openLanePanel(laneId: string): void {
    const lane = this.laneManager.getLane(laneId);
    if (!lane) {
      vscode.window.showErrorMessage(`Lane not found: ${laneId}`);
      return;
    }

    // Reuse existing panel if open
    const existing = this.panels.get(laneId);
    if (existing) {
      existing.reveal();
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      "claudeMultiPr.lane",
      `${lane.branchName}`,
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          vscode.Uri.joinPath(this.extensionUri, "webview-ui", "build"),
        ],
      }
    );

    panel.iconPath = new vscode.ThemeIcon("git-branch");
    panel.webview.html = this.getWebviewHtml(panel.webview, laneId);

    panel.webview.onDidReceiveMessage(
      (msg: WebviewMessage) => this.handleMessage(msg),
      undefined,
      this.disposables
    );

    panel.onDidDispose(() => {
      this.panels.delete(laneId);
    });

    this.panels.set(laneId, panel);

    // Send initial state
    const session = this.agentManager.getSession(laneId);
    sendStateUpdate(panel, lane, session?.getMessages() ?? []);
  }

  private async handleMessage(msg: WebviewMessage): Promise<void> {
    const apiKey = await this.authProvider.getToken();
    if (!apiKey && msg.type !== "requestState") {
      vscode.window.showErrorMessage("Please sign in with Claude first.");
      return;
    }

    const lane = this.laneManager.getLane(msg.laneId);
    if (!lane) return;

    try {
      switch (msg.type) {
        case "sendMessage": {
          let session = this.agentManager.getSession(msg.laneId);
          if (!session) {
            session = this.agentManager.createSession(
              msg.laneId,
              lane.branchName,
              lane.worktreePath,
              apiKey!
            );
          }
          this.laneManager.updateLaneStatus(msg.laneId, "agent-running");
          await session.sendMessage(msg.payload as string);
          this.laneManager.updateLaneStatus(msg.laneId, "idle");
          break;
        }

        case "approveAction": {
          const session = this.agentManager.getSession(msg.laneId);
          session?.resolveApproval(true);
          break;
        }

        case "rejectAction": {
          const session = this.agentManager.getSession(msg.laneId);
          session?.resolveApproval(false);
          break;
        }

        case "stopAgent": {
          this.agentManager.stopSession(msg.laneId);
          this.laneManager.updateLaneStatus(msg.laneId, "idle");
          break;
        }

        case "createPr": {
          const pr = await this.prService.createPr(
            lane.worktreePath,
            lane.branchName,
            "main",
            apiKey!
          );
          lane.prNumber = pr.number;
          lane.prUrl = pr.url;
          this.laneManager.updateLaneStatus(msg.laneId, "pr-ready");
          const panel = this.panels.get(msg.laneId);
          if (panel) {
            postToWebview(panel, { type: "prCreated", payload: pr });
          }
          break;
        }

        case "reviewPr": {
          const review = await this.prReviewer.reviewChanges(
            lane.worktreePath,
            apiKey!
          );
          const panel = this.panels.get(msg.laneId);
          if (panel) {
            postToWebview(panel, { type: "reviewResult", payload: review });
          }
          break;
        }

        case "scanVulnerabilities": {
          const scan = await this.vulnScanner.scan(
            lane.worktreePath,
            apiKey!
          );
          const panel = this.panels.get(msg.laneId);
          if (panel) {
            postToWebview(panel, { type: "scanResult", payload: scan });
          }
          break;
        }

        case "generateCommit": {
          const message = await this.prService.generateCommitMessage(
            lane.worktreePath,
            apiKey!
          );
          const panel = this.panels.get(msg.laneId);
          if (panel) {
            postToWebview(panel, {
              type: "agentMessage",
              payload: {
                role: "system",
                content: `Suggested commit message: ${message}`,
              },
            });
          }
          break;
        }

        case "requestState": {
          const panel = this.panels.get(msg.laneId);
          const session = this.agentManager.getSession(msg.laneId);
          if (panel && lane) {
            sendStateUpdate(panel, lane, session?.getMessages() ?? []);
          }
          break;
        }
      }
    } catch (error) {
      logError(`Error handling ${msg.type}`, error);
      const panel = this.panels.get(msg.laneId);
      if (panel) {
        postToWebview(panel, {
          type: "error",
          payload: { message: (error as Error).message },
        });
      }
    }
  }

  private getWebviewHtml(webview: vscode.Webview, laneId: string): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(
        this.extensionUri,
        "webview-ui",
        "build",
        "assets",
        "index.js"
      )
    );
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(
        this.extensionUri,
        "webview-ui",
        "build",
        "assets",
        "index.css"
      )
    );
    const nonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <link href="${styleUri}" rel="stylesheet">
  <title>Lane</title>
</head>
<body>
  <div id="app" data-lane-id="${laneId}"></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }

  dispose(): void {
    for (const panel of this.panels.values()) {
      panel.dispose();
    }
    this.panels.clear();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}

function getNonce(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let nonce = "";
  for (let i = 0; i < 32; i++) {
    nonce += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return nonce;
}
```

- [ ] **Step 4: Commit**

```bash
git add src/views/webview/
git commit -m "feat: add webview provider with message routing and state sync"
```

---

## Task 10: Status Bar Manager

**Files:**
- Create: `src/views/status-bar/status-bar-manager.ts`

- [ ] **Step 1: Create src/views/status-bar/status-bar-manager.ts**

```typescript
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
    this.item.tooltip = "Claude Multi-PR - Click to create new lane";

    const update = () => {
      const lanes = laneManager.getAllLanes();
      const running = lanes.filter((l) => l.status === "agent-running").length;
      const attention = lanes.filter((l) => l.status === "needs-attention").length;

      let text = `$(git-branch) ${lanes.length} lanes`;
      if (running > 0) text += ` $(sync~spin) ${running}`;
      if (attention > 0) text += ` $(bell) ${attention}`;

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
```

- [ ] **Step 2: Commit**

```bash
git add src/views/status-bar/
git commit -m "feat: add status bar showing lane count and agent activity"
```

---

## Task 11: Webview UI (Svelte Frontend)

**Files:**
- Create: `webview-ui/src/lib/vscode-api.ts`
- Create: `webview-ui/src/lib/types.ts`
- Create: `webview-ui/src/lib/stores/lane-store.ts`
- Create: `webview-ui/src/lib/stores/agent-store.ts`
- Create: `webview-ui/src/lib/stores/pr-store.ts`
- Create: `webview-ui/src/lib/components/LaneDashboard.svelte`
- Create: `webview-ui/src/lib/components/AgentChat.svelte`
- Create: `webview-ui/src/lib/components/FileChanges.svelte`
- Create: `webview-ui/src/lib/components/PrPanel.svelte`
- Create: `webview-ui/src/lib/components/VulnReport.svelte`
- Create: `webview-ui/src/lib/components/StatusBadge.svelte`
- Create: `webview-ui/src/lib/components/ApprovalBar.svelte`
- Modify: `webview-ui/src/App.svelte`
- Create: `webview-ui/src/styles/global.css`

- [ ] **Step 1: Create webview-ui/src/lib/vscode-api.ts**

```typescript
interface VsCodeApi {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

let api: VsCodeApi | undefined;

export function getVsCodeApi(): VsCodeApi {
  if (!api) {
    api = acquireVsCodeApi();
  }
  return api;
}

export function postMessage(type: string, laneId: string, payload?: unknown): void {
  getVsCodeApi().postMessage({ type, laneId, payload });
}
```

- [ ] **Step 2: Create webview-ui/src/lib/types.ts**

```typescript
export type LaneStatus =
  | "idle"
  | "agent-running"
  | "needs-attention"
  | "pr-ready"
  | "error";

export interface Lane {
  id: string;
  branchName: string;
  worktreePath: string;
  status: LaneStatus;
  description: string;
  prNumber?: number;
  prUrl?: string;
}

export interface AgentMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
}

export interface ApprovalRequest {
  laneId: string;
  requestId: string;
  action: string;
  description: string;
}

export interface ReviewIssue {
  severity: "critical" | "warning" | "suggestion";
  file: string;
  line?: number;
  message: string;
  category: string;
}

export interface ReviewResult {
  summary: string;
  issues: ReviewIssue[];
  approved: boolean;
}

export interface Vulnerability {
  severity: "critical" | "high" | "medium" | "low";
  type: string;
  file: string;
  line?: number;
  description: string;
  recommendation: string;
}

export interface ScanResult {
  vulnerabilities: Vulnerability[];
  score: number;
  scanDate: string;
}
```

- [ ] **Step 3: Create Svelte stores**

`webview-ui/src/lib/stores/lane-store.ts`:
```typescript
import { writable } from "svelte/store";
import type { Lane } from "../types";

export const currentLane = writable<Lane | null>(null);
```

`webview-ui/src/lib/stores/agent-store.ts`:
```typescript
import { writable } from "svelte/store";
import type { AgentMessage, ApprovalRequest } from "../types";

export const messages = writable<AgentMessage[]>([]);
export const pendingApproval = writable<ApprovalRequest | null>(null);
export const isAgentRunning = writable(false);
```

`webview-ui/src/lib/stores/pr-store.ts`:
```typescript
import { writable } from "svelte/store";
import type { ReviewResult, ScanResult } from "../types";

export const reviewResult = writable<ReviewResult | null>(null);
export const scanResult = writable<ScanResult | null>(null);
export const prUrl = writable<string | null>(null);
```

- [ ] **Step 4: Create Svelte components**

`webview-ui/src/lib/components/StatusBadge.svelte`:
```svelte
<script lang="ts">
  import type { LaneStatus } from "../types";

  interface Props {
    status: LaneStatus;
  }

  let { status }: Props = $props();

  const labels: Record<LaneStatus, string> = {
    idle: "Idle",
    "agent-running": "Running",
    "needs-attention": "Attention",
    "pr-ready": "PR Ready",
    error: "Error",
  };
</script>

<span class="badge {status}">{labels[status]}</span>

<style>
  .badge {
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
  }
  .idle { background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); }
  .agent-running { background: var(--vscode-progressBar-background); color: white; }
  .needs-attention { background: var(--vscode-editorWarning-foreground); color: black; }
  .pr-ready { background: var(--vscode-testing-iconPassed); color: white; }
  .error { background: var(--vscode-errorForeground); color: white; }
</style>
```

`webview-ui/src/lib/components/ApprovalBar.svelte`:
```svelte
<script lang="ts">
  import type { ApprovalRequest } from "../types";
  import { postMessage } from "../vscode-api";

  interface Props {
    request: ApprovalRequest;
  }

  let { request }: Props = $props();

  function approve() {
    postMessage("approveAction", request.laneId);
  }

  function reject() {
    postMessage("rejectAction", request.laneId);
  }
</script>

<div class="approval-bar">
  <div class="action-info">
    <strong>Agent wants to: {request.action}</strong>
    <pre>{request.description}</pre>
  </div>
  <div class="buttons">
    <button class="approve" onclick={approve}>Approve</button>
    <button class="reject" onclick={reject}>Reject</button>
  </div>
</div>

<style>
  .approval-bar {
    background: var(--vscode-editorWidget-background);
    border: 1px solid var(--vscode-editorWarning-foreground);
    border-radius: 4px;
    padding: 12px;
    margin: 8px 0;
  }
  pre {
    font-size: 12px;
    max-height: 150px;
    overflow: auto;
    margin: 8px 0;
  }
  .buttons { display: flex; gap: 8px; }
  button {
    padding: 4px 16px;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-weight: 600;
  }
  .approve { background: var(--vscode-testing-iconPassed); color: white; }
  .reject { background: var(--vscode-errorForeground); color: white; }
</style>
```

`webview-ui/src/lib/components/AgentChat.svelte`:
```svelte
<script lang="ts">
  import { messages, pendingApproval, isAgentRunning } from "../stores/agent-store";
  import { currentLane } from "../stores/lane-store";
  import ApprovalBar from "./ApprovalBar.svelte";
  import { postMessage } from "../vscode-api";

  let userInput = $state("");

  function send() {
    if (!userInput.trim() || !$currentLane) return;
    postMessage("sendMessage", $currentLane.id, userInput);
    userInput = "";
  }

  function stop() {
    if ($currentLane) {
      postMessage("stopAgent", $currentLane.id);
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }
</script>

<div class="chat">
  <div class="messages">
    {#each $messages as msg}
      <div class="message {msg.role}">
        <div class="role">{msg.role}</div>
        <div class="content">{msg.content}</div>
      </div>
    {/each}

    {#if $pendingApproval}
      <ApprovalBar request={$pendingApproval} />
    {/if}
  </div>

  <div class="input-area">
    <textarea
      bind:value={userInput}
      onkeydown={handleKeydown}
      placeholder="Ask the agent to do something..."
      rows="3"
    ></textarea>
    <div class="actions">
      <button onclick={send} disabled={$isAgentRunning || !userInput.trim()}>
        Send
      </button>
      {#if $isAgentRunning}
        <button class="stop" onclick={stop}>Stop</button>
      {/if}
    </div>
  </div>
</div>

<style>
  .chat { display: flex; flex-direction: column; height: 100%; }
  .messages { flex: 1; overflow-y: auto; padding: 8px; }
  .message { margin: 8px 0; padding: 8px; border-radius: 4px; }
  .user { background: var(--vscode-input-background); }
  .assistant { background: var(--vscode-editor-background); }
  .system { background: var(--vscode-editorWidget-background); font-style: italic; }
  .role { font-size: 11px; font-weight: 600; text-transform: uppercase; opacity: 0.7; margin-bottom: 4px; }
  .content { white-space: pre-wrap; word-break: break-word; }
  .input-area { border-top: 1px solid var(--vscode-panel-border); padding: 8px; }
  textarea {
    width: 100%; resize: vertical;
    background: var(--vscode-input-background);
    color: var(--vscode-input-foreground);
    border: 1px solid var(--vscode-input-border);
    border-radius: 4px; padding: 8px;
    font-family: var(--vscode-font-family);
  }
  .actions { display: flex; gap: 8px; margin-top: 8px; }
  button {
    padding: 6px 16px; border: none; border-radius: 4px;
    background: var(--vscode-button-background);
    color: var(--vscode-button-foreground);
    cursor: pointer; font-weight: 600;
  }
  button:disabled { opacity: 0.5; cursor: not-allowed; }
  .stop { background: var(--vscode-errorForeground); }
</style>
```

`webview-ui/src/lib/components/PrPanel.svelte`:
```svelte
<script lang="ts">
  import { currentLane } from "../stores/lane-store";
  import { reviewResult, scanResult, prUrl } from "../stores/pr-store";
  import { postMessage } from "../vscode-api";

  function createPr() {
    if ($currentLane) postMessage("createPr", $currentLane.id);
  }
  function reviewCode() {
    if ($currentLane) postMessage("reviewPr", $currentLane.id);
  }
  function scanVulns() {
    if ($currentLane) postMessage("scanVulnerabilities", $currentLane.id);
  }
  function genCommit() {
    if ($currentLane) postMessage("generateCommit", $currentLane.id);
  }
</script>

<div class="pr-panel">
  <h3>PR & Review</h3>

  <div class="actions">
    <button onclick={genCommit}>Generate Commit Message</button>
    <button onclick={reviewCode}>AI Code Review</button>
    <button onclick={scanVulns}>Vulnerability Scan</button>
    <button onclick={createPr} class="primary">Create Pull Request</button>
  </div>

  {#if $prUrl}
    <div class="pr-link">
      PR created: <a href={$prUrl}>{$prUrl}</a>
    </div>
  {/if}

  {#if $reviewResult}
    <div class="review">
      <h4>Review: {$reviewResult.approved ? "Approved" : "Changes Requested"}</h4>
      <p>{$reviewResult.summary}</p>
      {#each $reviewResult.issues as issue}
        <div class="issue {issue.severity}">
          <strong>[{issue.severity}]</strong> {issue.file}{issue.line ? `:${issue.line}` : ""} - {issue.message}
        </div>
      {/each}
    </div>
  {/if}

  {#if $scanResult}
    <div class="scan">
      <h4>Security Score: {$scanResult.score}/100</h4>
      {#each $scanResult.vulnerabilities as vuln}
        <div class="vuln {vuln.severity}">
          <strong>[{vuln.severity}] {vuln.type}</strong>
          <div>{vuln.file}{vuln.line ? `:${vuln.line}` : ""}</div>
          <div>{vuln.description}</div>
          <div class="fix">{vuln.recommendation}</div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .pr-panel { padding: 12px; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
  button {
    padding: 6px 12px; border: none; border-radius: 4px;
    background: var(--vscode-button-secondaryBackground);
    color: var(--vscode-button-secondaryForeground);
    cursor: pointer;
  }
  .primary {
    background: var(--vscode-button-background);
    color: var(--vscode-button-foreground);
  }
  .issue, .vuln { padding: 8px; margin: 4px 0; border-radius: 4px; border-left: 3px solid; }
  .critical { border-color: var(--vscode-errorForeground); }
  .high { border-color: var(--vscode-errorForeground); }
  .warning, .medium { border-color: var(--vscode-editorWarning-foreground); }
  .suggestion, .low { border-color: var(--vscode-editorInfo-foreground); }
  .fix { font-style: italic; margin-top: 4px; opacity: 0.8; }
  .pr-link { padding: 8px; background: var(--vscode-editorWidget-background); border-radius: 4px; }
</style>
```

`webview-ui/src/lib/components/VulnReport.svelte`:
```svelte
<script lang="ts">
  import { scanResult } from "../stores/pr-store";
</script>

{#if $scanResult}
  <div class="report">
    <h3>Vulnerability Report</h3>
    <div class="score">Score: <strong>{$scanResult.score}/100</strong></div>
    <div class="date">Scanned: {$scanResult.scanDate}</div>
    {#each $scanResult.vulnerabilities as vuln}
      <div class="entry {vuln.severity}">
        <div class="header">
          <span class="severity">{vuln.severity.toUpperCase()}</span>
          <span class="type">{vuln.type}</span>
        </div>
        <div class="location">{vuln.file}{vuln.line ? `:${vuln.line}` : ""}</div>
        <p>{vuln.description}</p>
        <p class="recommendation">{vuln.recommendation}</p>
      </div>
    {/each}
    {#if $scanResult.vulnerabilities.length === 0}
      <p class="clean">No vulnerabilities found.</p>
    {/if}
  </div>
{/if}

<style>
  .report { padding: 12px; }
  .score { font-size: 18px; margin: 8px 0; }
  .entry { padding: 12px; margin: 8px 0; border-radius: 4px; background: var(--vscode-editor-background); border-left: 4px solid; }
  .critical, .high { border-color: var(--vscode-errorForeground); }
  .medium { border-color: var(--vscode-editorWarning-foreground); }
  .low { border-color: var(--vscode-editorInfo-foreground); }
  .severity { font-weight: 700; }
  .recommendation { font-style: italic; opacity: 0.8; }
  .clean { color: var(--vscode-testing-iconPassed); }
</style>
```

`webview-ui/src/lib/components/FileChanges.svelte`:
```svelte
<script lang="ts">
  import { currentLane } from "../stores/lane-store";
</script>

<div class="file-changes">
  <h3>Working Directory</h3>
  {#if $currentLane}
    <p class="path">{$currentLane.worktreePath}</p>
    <p class="branch">Branch: <strong>{$currentLane.branchName}</strong></p>
  {/if}
</div>

<style>
  .file-changes { padding: 12px; }
  .path { font-family: var(--vscode-editor-font-family); font-size: 12px; opacity: 0.7; }
</style>
```

`webview-ui/src/lib/components/LaneDashboard.svelte`:
```svelte
<script lang="ts">
  import { currentLane } from "../stores/lane-store";
  import StatusBadge from "./StatusBadge.svelte";
  import AgentChat from "./AgentChat.svelte";
  import PrPanel from "./PrPanel.svelte";
  import FileChanges from "./FileChanges.svelte";

  let activeTab = $state<"chat" | "pr" | "files">("chat");
</script>

{#if $currentLane}
  <div class="dashboard">
    <header>
      <h2>{$currentLane.branchName}</h2>
      <StatusBadge status={$currentLane.status} />
    </header>

    <nav>
      <button class:active={activeTab === "chat"} onclick={() => activeTab = "chat"}>Agent Chat</button>
      <button class:active={activeTab === "pr"} onclick={() => activeTab = "pr"}>PR & Review</button>
      <button class:active={activeTab === "files"} onclick={() => activeTab = "files"}>Files</button>
    </nav>

    <div class="content">
      {#if activeTab === "chat"}
        <AgentChat />
      {:else if activeTab === "pr"}
        <PrPanel />
      {:else}
        <FileChanges />
      {/if}
    </div>
  </div>
{:else}
  <div class="empty">
    <h2>No lane selected</h2>
    <p>Create or select a branch lane from the sidebar.</p>
  </div>
{/if}

<style>
  .dashboard { display: flex; flex-direction: column; height: 100vh; }
  header { display: flex; align-items: center; gap: 12px; padding: 12px; border-bottom: 1px solid var(--vscode-panel-border); }
  h2 { margin: 0; font-size: 16px; }
  nav { display: flex; border-bottom: 1px solid var(--vscode-panel-border); }
  nav button {
    padding: 8px 16px; border: none; background: none;
    color: var(--vscode-foreground); cursor: pointer;
    border-bottom: 2px solid transparent;
  }
  nav button.active { border-bottom-color: var(--vscode-focusBorder); }
  .content { flex: 1; overflow: auto; }
  .empty { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; opacity: 0.7; }
</style>
```

- [ ] **Step 5: Update webview-ui/src/App.svelte**

```svelte
<script lang="ts">
  import { onMount } from "svelte";
  import LaneDashboard from "./lib/components/LaneDashboard.svelte";
  import { currentLane } from "./lib/stores/lane-store";
  import { messages, pendingApproval, isAgentRunning } from "./lib/stores/agent-store";
  import { reviewResult, scanResult, prUrl } from "./lib/stores/pr-store";
  import { postMessage } from "./lib/vscode-api";
  import "./styles/global.css";

  onMount(() => {
    const laneId = document.getElementById("app")?.dataset.laneId ?? "";

    window.addEventListener("message", (event) => {
      const msg = event.data;

      switch (msg.type) {
        case "stateUpdate":
          currentLane.set(msg.payload.lane);
          messages.set(msg.payload.messages);
          isAgentRunning.set(msg.payload.lane.status === "agent-running");
          break;

        case "agentMessage":
          messages.update((msgs) => [...msgs, msg.payload]);
          break;

        case "approvalRequest":
          pendingApproval.set(msg.payload);
          break;

        case "prCreated":
          prUrl.set(msg.payload.url);
          break;

        case "reviewResult":
          reviewResult.set(msg.payload);
          break;

        case "scanResult":
          scanResult.set(msg.payload);
          break;

        case "error":
          messages.update((msgs) => [
            ...msgs,
            {
              id: crypto.randomUUID(),
              role: "system" as const,
              content: `Error: ${msg.payload.message}`,
              timestamp: Date.now(),
            },
          ]);
          break;
      }
    });

    postMessage("requestState", laneId);
  });
</script>

<LaneDashboard />
```

- [ ] **Step 6: Create webview-ui/src/styles/global.css**

```css
:root {
  font-family: var(--vscode-font-family);
  font-size: var(--vscode-font-size);
  color: var(--vscode-foreground);
  background: var(--vscode-editor-background);
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

a {
  color: var(--vscode-textLink-foreground);
}

::-webkit-scrollbar {
  width: 8px;
}
::-webkit-scrollbar-thumb {
  background: var(--vscode-scrollbarSlider-background);
  border-radius: 4px;
}
```

- [ ] **Step 7: Commit**

```bash
git add webview-ui/
git commit -m "feat: add Svelte webview UI with chat, PR panel, and vulnerability reports"
```

---

## Task 12: Wire Everything in extension.ts

**Files:**
- Modify: `src/extension.ts`

- [ ] **Step 1: Rewrite src/extension.ts with full wiring**

```typescript
import * as vscode from "vscode";
import { COMMANDS, VIEWS } from "./constants";
import { initLogger, log } from "./utils/logger";
import { EventBus } from "./events/event-bus";
import { ClaudeAuthProvider } from "./auth/claude-auth-provider";
import { GitService } from "./git/git-service";
import { WorktreeManager } from "./git/worktree-manager";
import { LaneManager } from "./lanes/lane-manager";
import { AgentManager } from "./agents/agent-manager";
import { PrService } from "./pr/pr-service";
import { PrReviewer } from "./pr/pr-reviewer";
import { VulnerabilityScanner } from "./pr/vulnerability-scanner";
import { LaneTreeProvider } from "./views/sidebar/lane-tree-provider";
import { WebviewProvider } from "./views/webview/webview-provider";
import { StatusBarManager } from "./views/status-bar/status-bar-manager";

export function activate(context: vscode.ExtensionContext): void {
  const outputChannel = vscode.window.createOutputChannel("Claude Multi-PR");
  initLogger(outputChannel);
  log("Activating Claude Multi-PR extension...");

  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  if (!workspaceFolder) {
    log("No workspace folder open. Extension features require a git repository.");
    return;
  }

  const repoRoot = workspaceFolder.uri.fsPath;

  // Core services
  const eventBus = new EventBus();
  const authProvider = new ClaudeAuthProvider(context);
  const gitService = new GitService(repoRoot);
  const worktreeManager = new WorktreeManager(repoRoot);
  const laneManager = new LaneManager(worktreeManager, eventBus, context.globalState);
  const agentManager = new AgentManager(eventBus);
  const prService = new PrService(gitService);
  const prReviewer = new PrReviewer(gitService);
  const vulnScanner = new VulnerabilityScanner();

  // Views
  const treeProvider = new LaneTreeProvider(laneManager, eventBus);
  vscode.window.registerTreeDataProvider(VIEWS.LANES, treeProvider);

  const webviewProvider = new WebviewProvider(
    context.extensionUri,
    laneManager,
    agentManager,
    prService,
    prReviewer,
    vulnScanner,
    authProvider,
    eventBus
  );

  const statusBar = new StatusBarManager(laneManager, eventBus);

  // Commands
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMANDS.NEW_LANE, async () => {
      const branchName = await vscode.window.showInputBox({
        prompt: "Branch name for new lane",
        placeHolder: "feature/my-feature",
        validateInput: (v) => (v && /^[a-zA-Z0-9/_-]+$/.test(v) ? undefined : "Invalid branch name"),
      });
      if (!branchName) return;

      const description = await vscode.window.showInputBox({
        prompt: "Brief description (optional)",
        placeHolder: "Add user authentication",
      });

      try {
        const lane = await laneManager.createLane({
          branchName,
          description: description ?? "",
        });
        webviewProvider.openLanePanel(lane.id);
      } catch (err) {
        vscode.window.showErrorMessage(`Failed to create lane: ${(err as Error).message}`);
      }
    }),

    vscode.commands.registerCommand(COMMANDS.OPEN_LANE, (laneId: string) => {
      webviewProvider.openLanePanel(laneId);
    }),

    vscode.commands.registerCommand(COMMANDS.DELETE_LANE, async (item: { lane: { id: string; branchName: string } }) => {
      const confirm = await vscode.window.showWarningMessage(
        `Delete lane "${item.lane.branchName}"? This removes the worktree and branch.`,
        { modal: true },
        "Delete"
      );
      if (confirm === "Delete") {
        agentManager.stopSession(item.lane.id);
        await laneManager.deleteLane(item.lane.id);
      }
    }),

    vscode.commands.registerCommand(COMMANDS.SIGN_IN, async () => {
      try {
        await vscode.authentication.getSession("claude", ["claude-api"], {
          createIfNone: true,
        });
        vscode.window.showInformationMessage("Signed in to Claude successfully.");
      } catch {
        vscode.window.showErrorMessage("Failed to sign in to Claude.");
      }
    }),

    vscode.commands.registerCommand(COMMANDS.SIGN_OUT, async () => {
      const sessions = await authProvider.getSessions();
      for (const session of sessions) {
        await authProvider.removeSession(session.id);
      }
      vscode.window.showInformationMessage("Signed out of Claude.");
    }),

    vscode.commands.registerCommand(COMMANDS.STOP_AGENT, (item: { lane: { id: string } }) => {
      agentManager.stopSession(item.lane.id);
      laneManager.updateLaneStatus(item.lane.id, "idle");
    }),

    vscode.commands.registerCommand(COMMANDS.EDIT_RULES, async () => {
      const rulesPath = vscode.Uri.joinPath(workspaceFolder.uri, ".claude-rules.md");
      try {
        await vscode.workspace.fs.stat(rulesPath);
      } catch {
        await vscode.workspace.fs.writeFile(
          rulesPath,
          Buffer.from(
            "# Agent Rules\n\n## Code Style\n- Follow existing patterns\n\n## Testing\n- Write tests for new features\n\n## Security\n- Never commit secrets\n- Validate all inputs\n"
          )
        );
      }
      await vscode.window.showTextDocument(rulesPath);
    })
  );

  // Disposables
  context.subscriptions.push(
    eventBus,
    authProvider,
    agentManager,
    statusBar,
    { dispose: () => webviewProvider.dispose() },
    { dispose: () => treeProvider.dispose() },
    outputChannel
  );

  log("Claude Multi-PR extension activated successfully.");
}

export function deactivate(): void {
  // All cleanup handled by disposables
}
```

- [ ] **Step 2: Verify full build**

```bash
npm run build
```
Expected: Both extension and webview build successfully.

- [ ] **Step 3: Commit**

```bash
git add src/extension.ts
git commit -m "feat: wire all services, views, and commands in extension entry point"
```

---

## Task 13: Default Rules Template & .claude-rules.md

**Files:**
- Create: `.claude-rules.md`

- [ ] **Step 1: Create .claude-rules.md**

```markdown
# Claude Agent Rules

## Code Quality
- Follow existing project patterns and conventions
- Write clean, readable code with meaningful variable names
- Keep functions small and focused (under 50 lines)

## Testing
- Write tests for all new functionality
- Ensure existing tests still pass before committing
- Include edge cases in test coverage

## Security
- Never commit secrets, API keys, or tokens
- Validate and sanitize all user inputs
- Use parameterized queries for database operations
- Avoid eval() and dynamic code execution
- Check for path traversal in file operations

## Git
- Write clear, descriptive commit messages (conventional commits)
- Make small, atomic commits
- Never force push

## PR Guidelines
- PRs should be focused on a single feature or fix
- Include a clear description of changes
- Reference related issues
```

- [ ] **Step 2: Commit**

```bash
git add .claude-rules.md
git commit -m "feat: add default agent rules template"
```

---

## Task 14: Package, Test & Launch Verification

**Files:**
- Create: `test/runTest.ts`
- Modify: `package.json` (if needed)

- [ ] **Step 1: Create test/runTest.ts**

```typescript
import * as path from "path";
import { runTests } from "@vscode/test-electron";

async function main() {
  try {
    const extensionDevelopmentPath = path.resolve(__dirname, "..");
    const extensionTestsPath = path.resolve(__dirname, "./suite/index");
    await runTests({ extensionDevelopmentPath, extensionTestsPath });
  } catch (err) {
    console.error("Failed to run tests:", err);
    process.exit(1);
  }
}

main();
```

- [ ] **Step 2: Test extension loads in VS Code**

```bash
# Package the extension
npx vsce package --no-dependencies

# The .vsix file can be installed via:
# code --install-extension claude-multi-pr-0.1.0.vsix
```
Expected: VSIX file created without errors.

- [ ] **Step 3: Final commit**

```bash
git add test/ .claude-rules.md
git commit -m "feat: add test runner and finalize v0.1.0"
```

---

## Summary

| Task | Component | Parallel Group |
|------|-----------|---------------|
| 1 | Project Scaffold & Build | A (first) |
| 2 | Event Bus & Utilities | B |
| 3 | Claude OAuth Auth | B |
| 4 | Git Service & Worktrees | B |
| 5 | Lane Manager | C (depends on 2, 4) |
| 6 | Agent Sessions & Tools | C (depends on 2, 3) |
| 7 | PR Service & Scanner | C (depends on 4) |
| 8 | Sidebar TreeView | D (depends on 5) |
| 9 | Webview Provider | D (depends on 5, 6, 7) |
| 10 | Status Bar | D (depends on 5) |
| 11 | Svelte UI Components | B (independent) |
| 12 | Wire extension.ts | E (depends on all) |
| 13 | Rules Template | B (independent) |
| 14 | Package & Test | F (final) |
