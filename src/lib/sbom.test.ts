import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSbom } from "./sbom.ts";

test("invalid SPDX package list fails safely", () => {
  assert.equal(parseSbom(null), null);
  assert.equal(parseSbom({ sbom: { packages: "invalid" } }), null);
});
test("parses direct dependencies and normalizes inverse SPDX dependency edges", () => {
  const result = parseSbom({
    sbom: {
      packages: [
        { SPDXID: "SPDXRef-Repository", name: "sample" },
        { SPDXID: "SPDXRef-React", name: "react", versionInfo: "19.2.1",
          externalRefs: [{ referenceLocator: "pkg:npm/react@19.2.1" }] },
        { SPDXID: "SPDXRef-Other", name: "other" },
      ],
      relationships: [
        { spdxElementId: "SPDXRef-DOCUMENT", relatedSpdxElement: "SPDXRef-Repository", relationshipType: "DESCRIBES" },
        { spdxElementId: "SPDXRef-Repository", relatedSpdxElement: "SPDXRef-React", relationshipType: "DEPENDS_ON" },
        { spdxElementId: "SPDXRef-Other", relatedSpdxElement: "SPDXRef-Repository", relationshipType: "DEPENDENCY_OF" },
      ],
    },
  });
  assert.ok(result);
  assert.equal(result.total, 2);
  assert.equal(result.direct, 2);
  assert.ok(result.edges.some((edge) => edge.from === "SPDXRef-Repository" && edge.to === "SPDXRef-Other"));
  assert.deepEqual(result.ecosystems, [{ name: "npm", count: 1 }, { name: "outros", count: 1 }]);
});
