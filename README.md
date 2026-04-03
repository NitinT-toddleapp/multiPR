# Claude Multi-PR Agent

An open-source VS Code extension for parallel multi-branch development powered by Claude AI. Work on multiple features simultaneously — each branch runs in an isolated git worktree with its own Claude agent, all visible in a single VS Code window.

## Features

- **Multi-branch lanes** — each branch is an isolated git worktree shown as a tab. No more `git stash` or `git checkout` context-switching.
- **Parallel Claude agents** — up to 3 agents running simultaneously, each working independently on its branch.
- **Live status indicators** — sidebar and status bar show which lanes need attention at a glance.
- **AI-powered PRs** — Claude generates commit messages, PR titles, and descriptions from your diff.
- **AI code review** — get a full review (security, logic, style, performance, testing) before you ship.
- **Vulnerability scanning** — scan across 10 categories: injection, XSS, auth, secrets, path traversal, crypto, and more.
- **Agent rules** — configure agent behavior via `.claude-rules.md` in your project root.
- **Approval workflow** — choose manual, auto-safe (approve reads, ask for writes), or fully automatic.

## Requirements

- VS Code 1.90+
- A git repository open in VS Code
- A [Claude API key](https://console.anthropic.com/) (starts with `sk-ant-`)
- A GitHub Personal Access Token (for PR creation)

## Getting Started

### 1. Install the extension

```bash
code --install-extension claude-multi-pr-0.1.0.vsix
```

Or install from the VS Code Marketplace (once published).

### 2. Sign in with Claude

Open the **Claude Multi-PR** panel in the Activity Bar, then click the sign-in button and enter your API key when prompted. Your key is stored securely in the OS keychain.

### 3. Configure GitHub token (for PR creation)

In VS Code settings (`Cmd+,`), search for `claudeMultiPr.githubToken` and add your GitHub Personal Access Token with `repo` scope.

### 4. Create your first lane

Click the **+** button in the Branch Lanes sidebar. Enter a branch name (e.g. `feature/auth`) and an optional description of what you plan to build.

Each lane opens as a tab with:
- **Agent Chat** — send tasks to Claude, approve/reject tool calls
- **PR & Review** — generate commit messages, run AI review, scan for vulnerabilities, create PR
- **Info** — branch name, worktree path, description

### 5. Ship features in parallel

Create multiple lanes and let agents work on them simultaneously. The status bar shows:

```
⑂ 3 lanes  ↻ 2  🔔 1
```

- `↻ 2` — 2 agents currently running
- `🔔 1` — 1 lane needs your attention (approval required)

Click any lane in the sidebar to jump to it.

## Configuration

| Setting | Default | Description |
|---------|---------|-------------|
| `claudeMultiPr.worktreeDir` | `.worktrees` | Directory for git worktrees (relative to repo root) |
| `claudeMultiPr.approvalMode` | `manual` | `manual` \| `auto-safe` \| `auto` |
| `claudeMultiPr.maxParallelAgents` | `3` | Maximum simultaneous agent sessions |
| `claudeMultiPr.githubToken` | `` | GitHub PAT for PR operations |

### Approval Modes

| Mode | Behaviour |
|------|-----------|
| `manual` | Approve every file read, write, and command |
| `auto-safe` | Auto-approve reads; ask for writes and commands |
| `auto` | Approve everything automatically |

## Agent Rules

Create `.claude-rules.md` in your project root to guide agent behaviour:

```markdown
# Agent Rules

## Code Style
- Use TypeScript strict mode
- Follow existing naming conventions

## Testing
- Write Jest tests for all new functions

## Security
- Never log secrets or tokens
```

Run **Claude Multi-PR: Edit Agent Rules** from the Command Palette to open or create this file.

## Commands

| Command | Description |
|---------|-------------|
| `Claude Multi-PR: New Branch Lane` | Create a new worktree-backed lane |
| `Claude Multi-PR: Sign In with Claude` | Store your API key |
| `Claude Multi-PR: Sign Out` | Remove stored API key |
| `Claude Multi-PR: Edit Agent Rules` | Open `.claude-rules.md` |
| `Claude Multi-PR: Stop Agent` | Stop the running agent in a lane |

Right-click any lane in the sidebar for: Open, Create Pull Request, Review with AI, Scan Vulnerabilities, Delete Lane, Stop Agent.

## How it Works

Each lane is a [git worktree](https://git-scm.com/docs/git-worktree) — a full checkout of your repo on a separate branch, in a subdirectory. Changes in one lane never affect another. When you delete a lane, the worktree and branch are cleaned up automatically.

```
your-repo/
├── .worktrees/
│   ├── feature/auth/       ← Lane 1 worktree
│   ├── feature/payments/   ← Lane 2 worktree
│   └── fix/login-bug/      ← Lane 3 worktree
└── ...
```

Each agent session uses the Claude API directly with your key — no data leaves your machine except to Anthropic and GitHub.

## License

MIT
