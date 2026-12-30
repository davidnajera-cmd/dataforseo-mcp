import { randomUUID } from "node:crypto";
import { getPersistenceSql, ensurePersistenceSchema } from "./persistence-store.js";
import { approvalRequestFingerprint } from "./mcp-execution-trace.js";
import { ACTION_TOOL_NAMES, PAID_TOOL_NAMES } from "./mcp-tool-inventory.js";

export const REVIEW_REPLY_TOOL = "zernio_googlebusiness_review_reply_upsert";

export function isValidReviewReplyRequest(args: unknown): args is Record<string, string> {
  if (!args || typeof args !== "object" || Array.isArray(args)) return false;
  const value = args as Record<string, unknown>;
  if (Object.keys(value).some((key) => !["account_id", "profile_id", "review_id", "comment"].includes(key))) return false;
  return typeof value.review_id === "string" && value.review_id.length > 0 && value.review_id.length <= 512
    && typeof value.comment === "string" && value.comment.trim().length > 0 && value.comment.length <= 4096
    && (value.account_id === undefined || (typeof value.account_id === "string" && value.account_id.length > 0 && value.account_id.length <= 512))
    && (value.profile_id === undefined || (typeof value.profile_id === "string" && value.profile_id.length > 0 && value.profile_id.length <= 512));
}

export async function requestReviewReplyApproval(actorKeyId: number, args: unknown) {
  if (!Number.isSafeInteger(actorKeyId) || actorKeyId <= 0 || !isValidReviewReplyRequest(args)) throw new Error("invalid_approval_request");
  const sql = getPersistenceSql();
  if (!sql) throw new Error("approval_store_unavailable");
  await ensurePersistenceSchema();
  const fingerprint = approvalRequestFingerprint(REVIEW_REPLY_TOOL, args);
  const approved = await sql`
    select id::text, expires_at::text, status from mcp_approval_requests
    where actor_key_id = ${actorKeyId} and tool_name = ${REVIEW_REPLY_TOOL} and request_fingerprint = ${fingerprint}
      and status = 'approved' and expires_at > now()
    order by decided_at desc limit 1
  ` as Array<{ id: string; expires_at: string; status: string }>;
  if (approved[0]) return approved[0];
  await sql`update mcp_approval_requests set status = 'expired' where actor_key_id = ${actorKeyId} and tool_name = ${REVIEW_REPLY_TOOL} and request_fingerprint = ${fingerprint} and status = 'pending' and expires_at <= now()`;
  const rows = await sql`
    insert into mcp_approval_requests (id, actor_key_id, tool_name, request_fingerprint, arguments, expires_at)
    values (${randomUUID()}::uuid, ${actorKeyId}, ${REVIEW_REPLY_TOOL}, ${fingerprint}, ${JSON.stringify(args)}::jsonb, now() + interval '60 minutes')
    on conflict (actor_key_id, tool_name, request_fingerprint) where status = 'pending'
    do update set created_at = mcp_approval_requests.created_at
    returning id::text, expires_at::text, status
  ` as Array<{ id: string; expires_at: string; status: string }>;
  return rows[0];
}

export async function listReviewReplyApprovalRequests() {
  const sql = getPersistenceSql();
  if (!sql) throw new Error("approval_store_unavailable");
  await ensurePersistenceSchema();
  return await sql`
    select id::text, actor_key_id::text, tool_name, arguments, created_at::text, expires_at::text
    from mcp_approval_requests where status = 'pending' and expires_at > now()
    order by created_at desc limit 50
  ` as Array<{ id: string; actor_key_id: string; tool_name: string; arguments: Record<string, string>; created_at: string; expires_at: string }>;
}

export async function decideReviewReplyApprovalRequest(id: string, decision: "approve" | "reject") {
  const sql = getPersistenceSql();
  if (!sql) throw new Error("approval_store_unavailable");
  await ensurePersistenceSchema();
  if (decision === "reject") {
    const rows = await sql`
      update mcp_approval_requests set status = 'rejected', decided_at = now()
      where id = ${id}::uuid and status = 'pending' and expires_at > now()
      returning id::text
    ` as Array<{ id: string }>;
    return rows[0] ?? null;
  }
  const rows = await sql`
    with approved as (
      update mcp_approval_requests set status = 'approved', decided_at = now()
      where id = ${id}::uuid and status = 'pending' and expires_at > now() and tool_name = ${REVIEW_REPLY_TOOL}
      returning id, actor_key_id, tool_name, request_fingerprint, expires_at
    ), grant_created as (
      insert into mcp_action_approvals (id, actor_key_id, tool_name, request_fingerprint, approved_by, reason, expires_at)
      select ${randomUUID()}::uuid, actor_key_id, tool_name, request_fingerprint, 'SEO admin token', 'Exact Google Business review reply approved', expires_at from approved
      returning id
    )
    select approved.id::text from approved join grant_created on true
  ` as Array<{ id: string }>;
  return rows[0] ?? null;
}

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
