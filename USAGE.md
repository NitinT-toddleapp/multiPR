# Claude Multi-PR Agent — Usage Guide

> **No API key needed.** If you have Claude Code installed and logged in, you're ready to go.

---

## What This Extension Does

Claude Multi-PR lets you run **parallel development lanes** — each lane is an isolated git worktree on its own branch. An AI agent works inside each lane and can read/write files, run commands, review code, scan for vulnerabilities, and push pull requests to GitHub.

You can run up to 3 lanes simultaneously (configurable), each with its own agent session.

---

## Installation

### From VSIX (current build)

```bash
# In the extension root
npm run package          # produces claude-multi-pr-0.1.0.vsix
```

Then in VS Code: **Command Palette → Extensions: Install from VSIX…** → select the `.vsix` file.

### From source (development mode)

```bash
npm install
cd webview-ui && npm install && cd ..
npm run build
```

Press **F5** in VS Code to open a new Extension Development Host window.

---

## AI Provider Setup (pick one)

The extension works with three backends. You do **not** need all three — just configure whichever you have.

### Option A — Claude Code CLI (recommended if you have Claude access)

This uses the `claude` CLI that comes with Claude Code. It authenticates via OAuth (the same login you use for Claude), so **no API key is required**.

**Prerequisites:**
- Claude Code is installed: `npm install -g @anthropic-ai/claude-code`
- You are logged in: `claude login`

**Configuration:**

Open VS Code Settings (`⌘,`) and search for `claudeMultiPr`:

```json
"claudeMultiPr.llmProvider": "claude-cli"
```

Or leave it at `"auto"` — the extension will detect Claude Code automatically.

**Verify it works:**
```bash
claude -p "say hello"
# Should print a greeting
```

---

### Option B — Anthropic API Key

If you have an `sk-ant-*` API key:

1. Open the Claude Multi-PR sidebar (click the icon in the Activity Bar).
2. Click **Sign In with Claude** in the sidebar header.
3. Paste your `sk-ant-…` key when prompted.

Set the provider:
```json
"claudeMultiPr.llmProvider": "claude-api"
```

---

### Option C — Local LLM (LM Studio, Ollama, Jan, etc.)

Any OpenAI-compatible endpoint works. No Claude account or API key needed.

**LM Studio example:**
1. Start LM Studio, load a model (e.g. `CodeLlama-13B`), enable the local server.
2. Configure:

```json
"claudeMultiPr.llmProvider": "openai-compatible",
"claudeMultiPr.openaiCompatBaseUrl": "http://localhost:1234/v1",
"claudeMultiPr.openaiCompatModel": "codellama-13b"
```

**Ollama example:**
```json
"claudeMultiPr.llmProvider": "openai-compatible",
"claudeMultiPr.openaiCompatBaseUrl": "http://localhost:11434/v1",
"claudeMultiPr.openaiCompatModel": "llama3"
```

---

### Option D — No AI (lane management + GitHub PR only)

```json
"claudeMultiPr.llmProvider": "none"
```

You can still create branches, worktrees, and push PRs to GitHub — just without AI-generated descriptions.

---

## GitHub Setup (for PR creation)

To push PRs, the extension needs a GitHub Personal Access Token:

1. Go to [github.com/settings/tokens](https://github.com/settings/tokens) → **Generate new token (classic)**.
2. Grant scopes: `repo` (full) is sufficient.
3. Add to VS Code settings:

```json
"claudeMultiPr.githubToken": "ghp_yourtoken..."
```

---

## Core Workflow

### 1. Open the sidebar

Click the **Claude Multi-PR** icon in the Activity Bar (left side of VS Code). The Branch Lanes panel appears.

### 2. Create a lane

Click the **+** button in the sidebar header (or **Command Palette → Claude Multi-PR: New Branch Lane**).

- Enter a branch name: e.g. `feature/user-auth`
- Enter an optional description: e.g. "Add OAuth login with GitHub"

The extension creates a git worktree at `.worktrees/feature/user-auth` and a new branch. The lane panel opens automatically.

### 3. Talk to the agent

In the lane panel, type a task in the chat input:

> "Add a login button to the header. Use the existing Button component. Write tests."

The agent will:
1. Read relevant files
2. Make changes (with your approval if `approvalMode` is `manual`)
3. Report what it did

### 4. Approve or reject actions

By default (`approvalMode: "manual"`), every file write and command run requires your approval. You'll see an **Approve / Reject** bar in the panel.

Change approval mode in settings:
```json
"claudeMultiPr.approvalMode": "auto-safe"   // auto-approve reads, ask for writes
"claudeMultiPr.approvalMode": "auto"         // approve everything automatically
```

### 5. Generate a commit message

Click **Generate Commit Message** in the lane panel. The AI analyzes the diff and suggests a commit message in conventional-commits format.

### 6. Review the code

Click **Review with AI** to get a structured code review:
- Security issues
- Logic errors
- Performance concerns
- Style suggestions

### 7. Scan for vulnerabilities

Click **Scan Vulnerabilities** for a security audit of all files in the worktree.

### 8. Create a pull request

Click **Create Pull Request**. The extension will:
1. Push the branch to GitHub
2. Generate a PR title and description (AI if available, template otherwise)
3. Open the PR on GitHub

The PR URL appears in the panel.

---

## Running Multiple Lanes in Parallel

Repeat **Create a lane** for each independent feature. Each lane has its own:
- Git branch and worktree
- Agent conversation history
- PR

You can have up to 3 running simultaneously (change with `claudeMultiPr.maxParallelAgents`).

**Example showcase scenario:**

| Lane | Branch | Task |
|------|--------|------|
| Lane 1 | `feature/auth` | Add user authentication |
| Lane 2 | `feature/dashboard` | Build analytics dashboard |
| Lane 3 | `bugfix/login-crash` | Fix crash on login page |

All three agents work simultaneously. Switch between lane panels using the sidebar.

---

## Agent Rules

Create a `.claude-rules.md` file in your repo root to give the agent standing instructions:

**Command Palette → Claude Multi-PR: Edit Agent Rules**

Example:
```markdown
# Agent Rules

## Code Style
- Use TypeScript strict mode
- Follow existing naming conventions

## Testing
- Write Jest tests for all new functions
- Mock external API calls

## Security
- Never commit secrets or API keys
- Validate all user inputs
```

The agent loads these rules at the start of every session.

---

## Settings Reference

| Setting | Default | Description |
|---------|---------|-------------|
| `claudeMultiPr.llmProvider` | `"auto"` | AI backend: `auto`, `claude-cli`, `claude-api`, `openai-compatible`, `none` |
| `claudeMultiPr.openaiCompatBaseUrl` | `http://localhost:11434/v1` | OpenAI-compat endpoint URL |
| `claudeMultiPr.openaiCompatModel` | `"llama3"` | Model name for OpenAI-compat |
| `claudeMultiPr.openaiCompatApiKey` | `""` | API key for OpenAI-compat (empty = no auth) |
| `claudeMultiPr.githubToken` | `""` | GitHub PAT for PR operations |
| `claudeMultiPr.approvalMode` | `"manual"` | `manual`, `auto-safe`, or `auto` |
| `claudeMultiPr.maxParallelAgents` | `3` | Max simultaneous agent sessions |
| `claudeMultiPr.worktreeDir` | `".worktrees"` | Where worktrees are created |

---

## Troubleshooting

**"Failed to start claude CLI"**
- Run `claude --version` in a terminal. If not found, install: `npm i -g @anthropic-ai/claude-code`
- Run `claude login` to authenticate

**"GitHub token not configured"**
- Add `claudeMultiPr.githubToken` to your VS Code settings

**"Worktree already exists"**
- Delete `.worktrees/<branch-name>` manually, then try again

**Lane shows error status**
- Open the Output panel → select "Claude Multi-PR" for detailed logs

**AI responses are slow with Claude CLI**
- This is normal for complex tasks. The CLI spawns a full Claude session per turn.
- For faster responses, use `claude-api` mode with an API key

---

## Architecture Overview

```
VS Code Extension
├── Sidebar (Branch Lanes tree)
├── Lane Webview Panel (Svelte UI)
│   ├── Agent Chat
│   ├── PR Creation / Review / Scan
│   └── File Changes view
├── LLM Providers
│   ├── AnthropicProvider  — Anthropic SDK (API key)
│   ├── ClaudeCliProvider  — claude -p subprocess (OAuth)
│   └── OpenAiCompatProvider — fetch (local LLMs)
├── AgentSession
│   ├── API key mode: structured tool-use loop (Anthropic SDK)
│   └── CLI/compat mode: text-protocol tool-use loop
├── Git Layer
│   ├── GitService — simple-git wrapper
│   └── WorktreeManager — git worktree lifecycle
└── PR Layer
    ├── PrService — GitHub API via Octokit
    ├── PrReviewer — AI code review
    └── VulnerabilityScanner — AI security audit
```
