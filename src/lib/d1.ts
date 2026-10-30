import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { RepositoryInsight } from "@/types/github";
import { securityScore } from "@/lib/security-score";

export type CheckHistory = {
  id: number;
  repository: string;
  checkedAt: string;
  securityState: string;
  alerts: number | null;
  isPartial: boolean;
  critical: number;
  high: number;
  medium: number;
  low: number;
  score: number | null;
  workflowState: string;
};

type CheckRow = {
  id: number;
  repository: string;
  checked_at: string;
  security_state: string;
  alerts: number | null;
  is_partial: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  score: number | null;
  workflow_state: string;
};

export async function monitoringDb(): Promise<D1Database | null> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const db = (env as typeof env & { DB?: D1Database }).DB;
    return db ?? null;
  } catch {
    // Native Next.js builds or unconfigured local environments may not have D1.
    return null;
  }
}

export async function storeChecks(
  db: D1Database,
  insights: RepositoryInsight[],
  checkedAt: string,
): Promise<void> {
  if (!insights.length) return;
  const sql = `INSERT INTO repository_checks
    (repository, checked_at, security_state, security_http_status, alerts, is_partial,
     critical, high, medium, low, score, workflow_state, latest_commit_at, error_count)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
  // D1 batch is atomic: avoid partially persisted inspection groups.
  await db.batch(
    insights.map((item) =>
      db.prepare(sql).bind(
        item.fullName,
        checkedAt,
        item.security.state,
        item.security.httpStatus,
        item.alerts,
        item.truncatedAlerts ? 1 : 0,
        item.critical,
        item.high,
        item.medium,
        item.low,
        item.alerts === null ? null : securityScore(item),
        item.workflow.state,
        item.latestCommitAt,
        item.errors.length,
      ),
    ),
  );
}

export async function readCheckHistory(
  db: D1Database,
  repository: string,
  limit = 30,
): Promise<CheckHistory[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const rows = await db.prepare(
    `SELECT id, repository, checked_at, security_state, alerts, is_partial,
            critical, high, medium, low, score, workflow_state
     FROM repository_checks WHERE repository = ?
     ORDER BY checked_at DESC, id DESC LIMIT ?`,
  ).bind(repository, safeLimit).all<CheckRow>();
  return rows.results.map((row) => ({
    id: row.id,
    repository: row.repository,
    checkedAt: row.checked_at,
    securityState: row.security_state,
    alerts: row.alerts,
    isPartial: row.is_partial === 1,
    critical: row.critical,
    high: row.high,
    medium: row.medium,
    low: row.low,
    score: row.score,
    workflowState: row.workflow_state,
  }));
}
