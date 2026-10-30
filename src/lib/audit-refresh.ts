import type { NpmAuditResult } from "../types/npm-audit";

/**
 * A new registry query is useful even without a lockfile change: advisories
 * can be published after dependencies were installed.
 */
export function auditRefreshNotice(
  previous: NpmAuditResult | undefined,
  current: NpmAuditResult,
): string | null {
  if (current.status !== "ready" || current.source !== "registry") return null;

  const revision = current.revision;
  if (!revision) return "Auditoria do npm Registry atualizada.";

  const shortRevision = revision.slice(0, 8);
  if (previous?.status === "ready" && previous.source === "registry" && previous.revision) {
    if (previous.revision !== revision) {
      return `Lockfile alterado (SHA ${previous.revision.slice(0, 8)} → ${shortRevision}). Auditoria atualizada.`;
    }
    return `Lockfile inalterado (SHA ${shortRevision}). Avisos consultados novamente no npm Registry.`;
  }

  return `Auditoria do npm Registry atualizada (lockfile SHA ${shortRevision}).`;
}
