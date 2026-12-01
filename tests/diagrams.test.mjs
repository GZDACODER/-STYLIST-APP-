// Admin → Workflows diagrams: only the two files in docs/diagrams/ are ever
// served, private and uncached (lib/diagrams.js, lib/diagramsServer.js).
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { DIAGRAM_NAMES, diagramFile, diagramHref } from "../lib/diagrams.js";
import { diagramResponse } from "../lib/diagramsServer.js";

test("only workflows and system-map are allowed", () => {
  assert.deepEqual(DIAGRAM_NAMES, ["workflows", "system-map"]);
  assert.equal(diagramFile("workflows"), "workflows.html");
  assert.equal(diagramFile("system-map"), "system-map.html");
  for (const bad of ["README", "README.md", "workflows.html", "../package", "..%2Fpackage", "constructor", "__proto__", "toString", "", null, undefined]) {
    assert.equal(diagramFile(bad), null, String(bad));
  }
  assert.equal(diagramHref("system-map"), "/dashboard/admin/workflows/diagram/system-map");
});

test("the response is the file, as private uncached sandboxed HTML", async () => {
  for (const name of DIAGRAM_NAMES) {
    const res = await diagramResponse(name);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "text/html; charset=utf-8");
    assert.equal(res.headers.get("cache-control"), "private, no-store");
    assert.match(res.headers.get("content-security-policy"), /sandbox allow-scripts/);
    assert.match(await res.text(), /^<!doctype html>/i);
  }
  assert.equal(await diagramResponse("../../package.json"), null);
  assert.equal(await diagramResponse("README"), null);
});
