import { test } from "node:test";
import assert from "node:assert/strict";
import { compareRepositoryRisk, securityScore } from "./security-score.ts";
import type { Repository, RepositoryInsight } from "../types/github";

function insight(values: Partial<RepositoryInsight> = {}): RepositoryInsight {
  return {
    fullName: "example/repo",
    security: { state: "available", httpStatus: 200 },
    alerts: 0, truncatedAlerts: false, critical: 0, high: 0,
    medium: 0, low: 0, topAlerts: [], allAlerts: [],
    workflow: { state: "none", name: null, url: null, updatedAt: null },
    latestCommitAt: null, latestCommitMessage: null, errors: [],
    ...values,
  };
}
function repo(name: string): Repository {
  return { id: 1, fullName: name, name, owner: "example",
    description: null, private: false, url: "https://github.com/" + name,
    defaultBranch: "main", language: null, pushedAt: null,
    stars: 0, archived: false };
}

test("score is 100 with no known alerts", () => assert.equal(securityScore(insight()), 100));
test("critical alerts carry a greater penalty than low severity", () => {
  assert.ok(securityScore(insight({ alerts: 1, critical: 1 })) < securityScore(insight({ alerts: 1, low: 1 })));
});
test("many vulnerabilities yield a bounded number, even when truncated", () => {
  const result = securityScore(insight({ alerts: 2000, critical: 1000, high: 1000, truncatedAlerts: true }));
  assert.ok(Number.isInteger(result) && result >= 0 && result <= 100);
});
test("zero without data is provisional and sorts behind verified results", () => {
  const entries = [repo("example/unverified"), repo("example/clean"), repo("example/risky")];
  const values = new Map<string, RepositoryInsight>([
    ["example/clean", insight({ fullName: "example/clean" })],
    ["example/risky", insight({ fullName: "example/risky", alerts: 7, high: 7 })],
  ]);
  entries.sort((a, b) => compareRepositoryRisk(a, b, values));
  assert.deepEqual(entries.map((item) => item.fullName), [
    "example/risky", "example/clean", "example/unverified",
  ]);
});
