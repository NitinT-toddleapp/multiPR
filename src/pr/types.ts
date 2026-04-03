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
  score: number;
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
