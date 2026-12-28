import assert from "node:assert/strict";
import test from "node:test";
import { snapshotTaskErrors } from "../src/snapshots/index.js";

test("nested provider failures are not reported as a successful snapshot", () => {
  assert.deepEqual(snapshotTaskErrors({ traffic: { ok: 6, failed: 1, errors: [{ domain: "example.com", source: "gsc" }] }, auto_expand: { added: 0, failed: 1, errors: [{ domain: "example.com", error: "GSC 403" }] }, rankings_core: { ok: 28, failed: 0, errors: [] } }), [
    { task: "traffic", failed: 1, errors: [{ domain: "example.com", source: "gsc" }] },
    { task: "auto_expand", failed: 1, errors: [{ domain: "example.com", error: "GSC 403" }] },
  ]);
});
