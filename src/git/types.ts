export interface WorktreeInfo {
  path: string;
  branch: string;
  head: string;
  isMain: boolean;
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
