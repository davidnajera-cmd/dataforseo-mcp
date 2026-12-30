import { randomUUID } from "node:crypto";
import { getPersistenceSql, ensurePersistenceSchema } from "./persistence-store.js";
import { approvalRequestFingerprint } from "./mcp-execution-trace.js";
import { ACTION_TOOL_NAMES, PAID_TOOL_NAMES } from "./mcp-tool-inventory.js";

export async function createMcpApproval(input: { actorKeyId: number; tool: string; args: Record<string, unknown>; reason: string; expiresMinutes: number }) {
  if (!Number.isSafeInteger(input.actorKeyId) || input.actorKeyId <= 0 || !Number.isSafeInteger(input.expiresMinutes) || input.expiresMinutes < 1 || input.expiresMinutes > 60 || input.reason.trim().length < 10 ||
      !(ACTION_TOOL_NAMES.has(input.tool) || PAID_TOOL_NAMES.has(input.tool))) throw new Error("invalid_approval_request");
  const sql = getPersistenceSql();
  if (!sql) throw new Error("approval_store_unavailable");
  await ensurePersistenceSchema();
  const actor = await sql`select id from seo_api_keys where id = ${input.actorKeyId} and revoked_at is null limit 1` as Array<{ id: number }>;
  if (!actor.length) throw new Error("actor_key_not_active");
  const id = randomUUID();
  const fingerprint = approvalRequestFingerprint(input.tool, input.args);
  const rows = await sql`
    insert into mcp_action_approvals (id, actor_key_id, tool_name, request_fingerprint, approved_by, reason, expires_at)
    values (${id}::uuid, ${input.actorKeyId}, ${input.tool}, ${fingerprint}, 'SEO admin token', ${input.reason.trim()}, now() + ${input.expiresMinutes} * interval '1 minute')
    returning id, actor_key_id, tool_name, created_at::text, expires_at::text
  ` as Array<{ id: string; actor_key_id: string; tool_name: string; created_at: string; expires_at: string }>;
  return rows[0];
}

export async function consumeMcpApproval(actorKeyId: number, tool: string, args: unknown): Promise<string | null> {
  const sql = getPersistenceSql();
  if (!sql) throw new Error("approval_store_unavailable");
  await ensurePersistenceSchema();
  const fingerprint = approvalRequestFingerprint(tool, args);
  const rows = await sql`
    update mcp_action_approvals set consumed_at = now()
    where id = (
      select id from mcp_action_approvals
      where actor_key_id = ${actorKeyId} and tool_name = ${tool} and request_fingerprint = ${fingerprint}
        and consumed_at is null and expires_at > now()
      order by created_at asc limit 1 for update skip locked
    ) and consumed_at is null
    returning id::text
  ` as Array<{ id: string }>;
  return rows[0]?.id ?? null;
}
