export type NpmSeverity = "critical" | "high" | "moderate" | "low" | "info";

export type NpmFinding = {
  packageName: string;
  severity: NpmSeverity;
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
      /** For local npm audit, count of vulnerable packages including metavulnerabilities. Registry counts advisories. */
      total: number;
      /** Available only for a complete local npm audit report. */
      affectedPackages: number | null;
      /** Packages with direct advisory entries. null when not determinable. */
      sourcePackages: string[] | null;
      /** Number of distinct advisories when provided by the source, not the count of affected packages. */
      advisoryCount: number | null;
      findings: NpmFinding[];
      scannedPackages: number | null;
      totalInstalled: number | null;
      revision: string | null;
      partial: boolean;
      note: string;
    }
  | { status: "missing"; message: string }
  | { status: "error"; message: string };
