import type { IncomingMessage, ServerResponse } from "node:http";
import { runSnapshot, type SnapshotTask } from "../../src/snapshots/index.js";
import { getRuntimeVariable, clearRuntimeVariableCache } from "../../src/runtime-config.js";
import { clearGoogleAccessTokenCache } from "../../src/gsc-client.js";

export const config = { maxDuration: 300 };

const weeklyTasks: Record<number, SnapshotTask> = { 1: "rankings_full", 2: "backlinks", 3: "llm" };

export default async function handler(req: IncomingMessage & { headers: Record<string, string | string[] | undefined> }, res: ServerResponse) {
  try {
    clearRuntimeVariableCache();
    clearGoogleAccessTokenCache();
    const expected = process.env.CRON_SECRET ?? await getRuntimeVariable("CRON_SECRET");
    if (!expected) { send(res, 500, { error: "CRON_SECRET not configured" }); return; }
    const auth = req.headers.authorization;
    const provided = (Array.isArray(auth) ? auth[0] : auth ?? "").replace(/^Bearer\s+/i, "");
    if (provided !== expected) { send(res, 401, { error: "unauthorized" }); return; }
    const task = weeklyTasks[new Date().getUTCDay()];
    if (!task) { send(res, 200, { status: "skipped", reason: "no_weekly_task_today" }); return; }
    const result = await runSnapshot([task]);
    send(res, 200, { ...result, scheduled: "weekly", task });
  } catch (error) {
    send(res, 500, { error: "snapshot_failed", message: error instanceof Error ? error.message : "Unexpected snapshot error" });
  }
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.writeHead(status);
  res.end(JSON.stringify(body));
}
