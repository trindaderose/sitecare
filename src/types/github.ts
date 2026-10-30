export type Repository = {
  id: number;
  fullName: string;
  name: string;
  owner: string;
  description: string | null;
  private: boolean;
  url: string;
  defaultBranch: string;
  language: string | null;
  pushedAt: string | null;
  stars: number;
  archived: boolean;
};

export type WorkflowState = "success" | "failure" | "pending" | "neutral" | "none" | "unknown";

export type WorkflowSummary = {
  state: WorkflowState;
  name: string | null;
  url: string | null;
  updatedAt: string | null;
};

export type SecurityAlert = {
  number: number;
  severity: "critical" | "high" | "medium" | "low" | "unknown";
  packageName: string;
  summary: string;
  url: string;
  malware: boolean;
};

export type SecurityCheckState = "available" | "access_required" | "rate_limited" | "unavailable";

export type RepositoryInsight = {
  fullName: string;
  security: { state: SecurityCheckState; httpStatus: number | null };
  alerts: number | null;
  truncatedAlerts: boolean;
  critical: number;
  high: number;
  medium: number;
  low: number;
  topAlerts: SecurityAlert[];
  allAlerts: SecurityAlert[];
  workflow: WorkflowSummary;
  latestCommitAt: string | null;
  latestCommitMessage: string | null;
  errors: string[];
};

export type RepositoriesResponse = {
  viewer: string;
  repositories: Repository[];
};

export type OverviewResponse = {
  inspections: RepositoryInsight[];
  checkedAt: string;
};
