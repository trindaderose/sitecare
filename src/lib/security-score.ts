import type { Repository, RepositoryInsight } from "../types/github";

export function securityScore(insight?: RepositoryInsight): number {
  if (!insight) return 0; // Provisional score, not a verified risk assessment.
  const weight =
    insight.critical * 12 +
    insight.high * 6 +
    insight.medium * 2 +
    insight.low * 0.5;
  return Math.max(0, Math.min(100, Math.round(100 * Math.exp(-weight / 30))));
}

export function compareRepositoryRisk(
  a: Repository,
  b: Repository,
  insights: ReadonlyMap<string, RepositoryInsight>,
): number {
  const left = insights.get(a.fullName);
  const right = insights.get(b.fullName);
  const validLeft = left?.alerts != null;
  const validRight = right?.alerts != null;
  if (validLeft !== validRight) return validLeft ? -1 : 1;
  return (
    securityScore(left) - securityScore(right) ||
    a.fullName.localeCompare(b.fullName, "pt-BR")
  );
}
