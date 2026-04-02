# Multi-PR Agentic VS Code Extension - Design Spec

## Vision
An open-source VS Code extension that lets developers manage multiple feature branches simultaneously in a single window, with Claude AI agents running in parallel on each branch. Users authenticate via Claude OAuth, and each "lane" (tab) represents an isolated git worktree/branch where an agent can write code, create PRs, review code, and scan for vulnerabilities.

## Core Features

### 1. Claude OAuth Authentication
- VS Code Authentication Provider for Claude/Anthropic
- OAuth2 PKCE flow via `vscode.authentication`
- Token stored in VS Code SecretStorage (OS keychain)
- Session management with refresh tokens

### 2. Multi-Branch Workspace (Branch Lanes)
- Each "lane" is a tab backed by a git worktree
- Sidebar TreeView shows all active lanes with status indicators
- Users can create/switch/delete lanes without `git checkout`
- Each lane is fully isolated - file edits in one lane don't affect others
- Visual indicators: agent running, needs attention, PR ready, conflicts

### 3. Claude Agent Sessions
- One agent session per lane/branch
- Agents execute tasks: write code, run tests, fix bugs
- Streaming responses displayed in webview per lane
- Approval workflow: auto-run or manual-approve modes
- Agent reads `.claude-rules.md` for project-specific instructions

### 4. PR Automation
- Create PR from any lane with AI-generated title/description
- AI commit message generation
- PR review powered by Claude (security, logic, style)
- Vulnerability scanning from multiple angles
- Status shown in lane indicator

### 5. Workflow Rules Engine
- `.claude-rules.md` at project root
- Configurable per-branch rules
- Security review checklist
- PR template customization
- Auto-test requirements before PR

## Architecture

```
┌─────────────────────────────────────────────┐
│              VS Code Extension Host          │
├──────────┬──────────┬──────────┬────────────┤
│ Auth     │ Lane     │ Agent    │ Git        │
│ Provider │ Manager  │ Manager  │ Service    │
├──────────┴──────────┴──────────┴────────────┤
│              Message Bus (EventEmitter)       │
├──────────┬──────────┬──────────┬────────────┤
│ Sidebar  │ Lane     │ Chat     │ PR         │
│ TreeView │ Webviews │ Webview  │ Webview    │
└──────────┴──────────┴──────────┴────────────┘
```

## Tech Stack
- TypeScript + esbuild
- Svelte 5 + Vite (webviews)
- VS Code Extension API
- simple-git (git/worktree operations)
- Claude API (@anthropic-ai/sdk)
- @octokit/rest (GitHub PR operations)
