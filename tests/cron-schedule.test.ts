import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

test("data capture remains scheduled while legacy analysis and real Slack sync are paused", () => {
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as { crons: Array<{ path: string }> };
  const paths = config.crons.map((cron) => cron.path);
  assert.ok(paths.includes("/api/cron/snapshot"));
  assert.ok(paths.includes("/api/cron/snapshot-weekly"));
  assert.ok(!paths.includes("/api/cron/agent"));
  assert.ok(!paths.includes("/api/cron/slack-sync"));
});
