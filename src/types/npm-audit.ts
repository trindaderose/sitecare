export type NpmFinding = {
  packageName: string;
  severity: "critical" | "high" | "moderate" | "low" | "info";
  title: string;
  url: string | null;
  via: string;
};

export type NpmAuditResult =
  | {
      status: "ready";
      source: "registry" | "local";
      critical: number;
      high: number;
      moderate: number;
      low: number;
      info: number;
      total: number;
      findings: NpmFinding[];
      scannedPackages: number | null;
      totalInstalled: number | null;
      revision: string | null;
      partial: boolean;
      note: string;
    }
  | { status: "missing"; message: string }
  | { status: "error"; message: string };
