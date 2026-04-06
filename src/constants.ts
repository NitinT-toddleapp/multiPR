export const EXTENSION_ID = "claudeMultiPr";
export const AUTH_PROVIDER_ID = "claude";
export const AUTH_PROVIDER_LABEL = "Claude AI";

export const COMMANDS = {
  NEW_LANE: `${EXTENSION_ID}.newLane`,
  DELETE_LANE: `${EXTENSION_ID}.deleteLane`,
  OPEN_LANE: `${EXTENSION_ID}.openLane`,
  REFRESH_LANES: `${EXTENSION_ID}.refreshLanes`,
  IMPORT_WORKTREES: `${EXTENSION_ID}.importWorktrees`,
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
