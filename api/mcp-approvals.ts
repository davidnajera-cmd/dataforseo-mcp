import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";
import { createMcpApproval } from "../src/mcp-approval-store.js";
import { assertVariablesAdminToken } from "../src/runtime-config.js";

const schema = z.object({
  actor_key_id: z.number().int().positive(),
  tool: z.string().min(1).max(160),
  arguments: z.record(z.string(), z.unknown()),
  reason: z.string().trim().min(10).max(1000),
  expires_minutes: z.number().int().min(1).max(60).default(15),
}).strict();

export default async function handler(req: IncomingMessage & { body?: unknown; headers: Record<string, string | string[] | undefined>; method?: string }, res: ServerResponse) {
  if (req.method !== "POST") { send(res, 405, { error: "method_not_allowed" }); return; }
  try {
    const token = req.headers["x-admin-token"];
    assertVariablesAdminToken(Array.isArray(token) ? token[0] : token);
    const body = req.body ?? await new Promise<string>((resolve, reject) => {
      let value = "";
      req.on("data", (chunk: Buffer) => { value += chunk.toString(); if (value.length > 32768) reject(new Error("request_too_large")); });
      req.on("end", () => resolve(value));
    });
    const input = schema.parse(typeof body === "string" ? JSON.parse(body) : body);
    const approval = await createMcpApproval({ actorKeyId: input.actor_key_id, tool: input.tool, args: input.arguments, reason: input.reason, expiresMinutes: input.expires_minutes });
    send(res, 201, { approval });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    if (message.includes("token")) { send(res, 401, { error: "unauthorized" }); return; }
    if (message === "invalid_approval_request" || message === "actor_key_not_active" || error instanceof z.ZodError) {
      send(res, 400, { error: "invalid_approval_request" });
      return;
    }
    send(res, 503, { error: "approval_store_unavailable" });
  }
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.writeHead(status);
  res.end(JSON.stringify(body));
}
