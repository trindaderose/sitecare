import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectRepository } from "./github.ts";

const originalFetch = globalThis.fetch;
const originalToken = process.env.GITHUB_TOKEN;

function mockResponse(data: unknown, status = 200, link = ""): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...(link ? { Link: link } : {}) },
  });
}

test("GitHub pagination failure retains counts but marks them partial", async () => {
  process.env.GITHUB_TOKEN = "test-token";
  globalThis.fetch = async (request) => {
    const url = String(request);
    if (url.includes("dependabot/alerts?") && !url.includes("page=2")) {
      return mockResponse([{
        number: 1, html_url: "https://github.com/example/repo/security/dependabot/1",
        security_vulnerability: { severity: "critical", package: { name: "example" } },
        security_advisory: { summary: "Test advisory" },
      }], 200, '<https://api.github.com/repos/example/repo/dependabot/alerts?page=2>; rel="next"');
    }
    if (url.includes("dependabot/alerts?") && url.includes("page=2")) return mockResponse({}, 503);
    if (url.includes("/actions/runs")) return mockResponse({ workflow_runs: [] });
    return mockResponse([]);
  };
  try {
    const result = await inspectRepository("example/repo", "main");
    assert.equal(result.alerts, 1);
    assert.equal(result.critical, 1);
    assert.equal(result.allAlerts[0]?.malware, false);
    assert.equal(result.truncatedAlerts, true);
    assert.ok(result.errors.some((error) => error.includes("páginas adicionais")));
  } finally {
    globalThis.fetch = originalFetch;
    if (originalToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = originalToken;
  }
});

test("missing Dependabot access does not report zero alerts", async () => {
  process.env.GITHUB_TOKEN = "test-token";
  globalThis.fetch = async (request) =>
    String(request).includes("dependabot/alerts")
      ? mockResponse({ message: "Forbidden" }, 403)
      : mockResponse(String(request).includes("actions/runs") ? { workflow_runs: [] } : []);
  try {
    const result = await inspectRepository("example/repo", "main");
    assert.equal(result.alerts, null);
    assert.equal(result.security.state, "access_required");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = originalToken;
  }
});

test("classifies malware only from the explicit advisory type", async () => {
  process.env.GITHUB_TOKEN = "test-token";
  globalThis.fetch = async (request) => {
    const url = String(request);
    if (url.includes("dependabot/alerts?")) return mockResponse([
      {
        number: 1, html_url: "https://github.com/example/repo/security/dependabot/1",
        security_vulnerability: { severity: "high", package: { name: "malicious-example" } },
        security_advisory: { type: "malware", summary: "Malicious package" },
      },
      {
        number: 2, html_url: "https://github.com/example/repo/security/dependabot/2",
        security_vulnerability: { severity: "high", package: { name: "regular-example" } },
        security_advisory: { type: "reviewed", summary: "Ordinary vulnerability mentions malware" },
      },
    ]);
    return mockResponse(url.includes("actions/runs") ? { workflow_runs: [] } : []);
  };
  try {
    const result = await inspectRepository("example/repo", "main");
    assert.equal(result.allAlerts.length, 2);
    assert.equal(result.allAlerts[0].malware, true);
    assert.equal(result.allAlerts[1].malware, false);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = originalToken;
  }
});
