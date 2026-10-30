import { test } from "node:test";
import assert from "node:assert/strict";
import { auditRefreshNotice } from "./audit-refresh.ts";
import type { NpmAuditResult } from "../types/npm-audit";

function ready(revision: string | null, source: "local" | "registry" = "registry"): NpmAuditResult {
  return {
    status: "ready",
    source,
    critical: 0,
    high: 0,
    moderate: 0,
    low: 0,
    info: 0,
    total: 0,
    affectedPackages: null,
    sourcePackages: [],
    advisoryCount: 0,
    findings: [],
    scannedPackages: 0,
    totalInstalled: 0,
    revision,
    partial: false,
    note: "",
  };
}

test("shows new lockfile revision after a registry refresh", () => {
  assert.match(
    auditRefreshNotice(ready("abcdef111111"), ready("fedcba222222")) ?? "",
    /Lockfile alterado \(SHA abcdef11 → fedcba22\)/,
  );
});

test("rechecks advisories when the lockfile revision is unchanged", () => {
  assert.match(
    auditRefreshNotice(ready("abcdef111111"), ready("abcdef111111")) ?? "",
    /Lockfile inalterado.*Avisos consultados novamente/,
  );
});

test("describes first registry audit without claiming a change", () => {
  assert.match(
    auditRefreshNotice(undefined, ready("abcdef111111")) ?? "",
    /Auditoria do npm Registry atualizada/,
  );
});

test("does not compare an imported local audit with a registry revision", () => {
  assert.doesNotMatch(
    auditRefreshNotice(ready(null, "local"), ready("abcdef111111")) ?? "",
    /Lockfile alterado/,
  );
});

test("does not show a success notice for a failed registry audit", () => {
  assert.equal(
    auditRefreshNotice(ready("abcdef111111"), { status: "error", message: "Falha de rede" }),
    null,
  );
});
