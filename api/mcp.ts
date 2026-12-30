import { createServer } from "../src/server.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { MCP_API_KEY_REQUESTS_PER_MINUTE, consumeMcpApiKeyQuota, validateApiKey, validateMcpAccessToken } from "../src/api-key-auth.js";
import { isToolInBundle, isValidBundle, type BundleName } from "../src/bundles.js";
import { requestedMcpToolName } from "../src/mcp-permissions.js";
import { authorizeMcpToolCall, getMcpToolCapability, requiresMcpIdempotency } from "../src/mcp-capabilities.js";
import { approvalRequestFingerprint, executionTraceFinalState, idempotencyKeyFingerprint, normalizeIdempotencyKey, normalizeTraceActorKeyId, redactExecutionArguments, serverGeneratedIdempotencyKey } from "../src/mcp-execution-trace.js";
import { consumeMcpApproval, requestReviewReplyApproval, REVIEW_REPLY_TOOL } from "../src/mcp-approval-store.js";
import { finishMcpExecutionRun, startMcpExecutionRun } from "../src/persistence-store.js";
import { findOutOfScopeOwnedHosts } from "../src/mcp-domain-scope.js";
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

// Some tools (seo_legacy_redirect_audit, bulk URL inspection, Apify scrapers,
// AI optimization LLM calls) routinely run 30-120s. Default Vercel function
// timeout is 60s — bump to 300s so the MCP can finish long-running tool calls
// without truncation. Per-tool internal time budgets still apply.
export const config = { maxDuration: 300 };

// The MCP endpoint provides access to paid providers and mutating workflows.
// Authentication is therefore mandatory for every bundle, including the
// default full bundle. Never make public access depend on an environment flag.
export function isMcpApiKeyRequired(_bundle: BundleName | undefined): boolean {
  return true;
}

export function isMcpRateLimitExceeded(requestCount: number): boolean {
  return requestCount > MCP_API_KEY_REQUESTS_PER_MINUTE;
}

export function isMcpToolAuthorized(toolName: string, capabilityScopes: readonly string[], allowLegacyMutations: boolean): boolean {
  return authorizeMcpToolCall(toolName, capabilityScopes, allowLegacyMutations).allowed;
}

export function canRequestReviewReplyApproval(toolName: string | undefined, bundle: BundleName | undefined): boolean {
  return toolName === REVIEW_REPLY_TOOL && (!bundle || isToolInBundle(toolName, bundle));
}

/**
 * Claude and ChatGPT exchange protocol setup messages before they attach
 * configured static request headers. Permit only non-executable protocol
 * traffic so they can persist the connector configuration; every tool call
 * still requires an API key.
 */
export function isUnauthenticatedConnectorProtocolRequest(body: unknown): boolean {
  const method = typeof body === "object" && body !== null
    ? (body as { method?: unknown }).method
    : undefined;
  return typeof method === "string" && method !== "tools/call";
}

export default async function handler(
  req: IncomingMessage & { body?: unknown; method?: string; headers: Record<string, string | string[] | undefined>; url?: string },
  res: ServerResponse
) {
  // CORS
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, mcp-session-id, x-api-key, x-mcp-idempotency-key, authorization");
  res.setHeader("Access-Control-Expose-Headers", "mcp-session-id, x-mcp-trace-id");
  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }

  // Parse query string for bundle and auth strategy
  const url = new URL(req.url ?? "/api/mcp", "http://localhost");
  const bundleParam = url.searchParams.get("bundle") ?? undefined;
  let bundle: BundleName | undefined = undefined;
  if (bundleParam) {
    if (!isValidBundle(bundleParam)) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "invalid_bundle", valid: ["research", "seo", "claude", "pauta", "agent", "chatgpt", "full"] }));
      return;
    }
    bundle = bundleParam;
  }

  let body = (req as unknown as { body?: unknown }).body;
  if (!body && req.method === "POST") {
    body = await new Promise<string>((resolve) => {
      let data = "";
      req.on("data", (chunk: Buffer) => { data += chunk.toString(); });
      req.on("end", () => resolve(data));
    });
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch { /* keep as string */ }
    }
  }

  // Auth: x-api-key header (preferred) OR Authorization: Bearer <key>.
  // The only unauthenticated exception is non-executable connector protocol
  // traffic required by clients before they apply static request headers.
  const apiKey = headerString(req.headers["x-api-key"]);
  const bearerToken = extractBearer(headerString(req.headers["authorization"]));
  const requireKey = isMcpApiKeyRequired(bundle);
  let completeTrace: (() => Promise<void>) | undefined;
  let actorKeyId: number | undefined;
  let capabilityScopes: string[] = [];
  let allowLegacyMutations = false;

  // Claude's web connector starts its OAuth flow only after a protected-resource
  // challenge. The dedicated Claude profile is its OAuth endpoint; other profiles retain
  // unauthenticated setup traffic for clients configured with static API keys.
  const allowUnauthenticatedProtocol = bundle !== "claude" && isUnauthenticatedConnectorProtocolRequest(body);
  if (requireKey && !allowUnauthenticatedProtocol) {
    const v = apiKey ? await validateApiKey(apiKey) : await validateMcpAccessToken(bearerToken);
    if (!v.valid) {
      res.writeHead(401, {
        "Content-Type": "application/json",
        "WWW-Authenticate": `Bearer resource_metadata="${oauthResourceMetadataUrl(req)}"`,
      });
      res.end(JSON.stringify({ error: "unauthorized", reason: v.reason, hint: "Authenticate through the MCP OAuth flow or provide x-api-key." }));
      return;
    }
    actorKeyId = normalizeTraceActorKeyId(v.id) ?? undefined;
    capabilityScopes = v.capability_scopes ?? [];
    allowLegacyMutations = v.capability_scopes === null && v.allow_mutations;
    // If the key has a bundle_scope set, enforce that the requested bundle is in scope.
    if (v.bundle_scope && bundle && !v.bundle_scope.includes(bundle)) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "forbidden", reason: "bundle_not_in_key_scope", allowed_bundles: v.bundle_scope }));
      return;
    }
    const toolName = requestedMcpToolName(body);
    const requestedIdempotencyKey = headerString(req.headers["x-mcp-idempotency-key"]);
    let idempotencyKey = normalizeIdempotencyKey(requestedIdempotencyKey);
    if (requestedIdempotencyKey && !idempotencyKey) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "invalid_idempotency_key", hint: "Use 8-128 letters, digits, dots, colons, underscores, or hyphens." }));
      return;
    }
    const capability = toolName ? getMcpToolCapability(toolName) : undefined;
    const requestArgs = body && typeof body === "object" ? (body as { params?: { arguments?: unknown } }).params?.arguments ?? {} : {};
    const outOfScopeHosts = toolName && v.domain_scope
      ? findOutOfScopeOwnedHosts(toolName, body, v.domain_scope)
      : [];
    if (outOfScopeHosts.length > 0) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "forbidden", reason: "domain_not_in_key_scope", domains: outOfScopeHosts }));
      return;
    }
    const permission = toolName ? authorizeMcpToolCall(toolName, v.capability_scopes ?? [], v.capability_scopes === null && v.allow_mutations) : { allowed: true } as const;
    const reviewReplyRequest = canRequestReviewReplyApproval(toolName, bundle);
    if (!permission.allowed && !reviewReplyRequest) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "forbidden", reason: permission.reason, tool: toolName, required_capability: permission.required_capability }));
      return;
    }
    const quota = apiKey ? await consumeMcpApiKeyQuota(apiKey) : { allowed: true, requestCount: 1 };
    if (!quota.allowed || isMcpRateLimitExceeded(quota.requestCount)) {
      res.writeHead(429, { "Content-Type": "application/json", "Retry-After": "60" });
      res.end(JSON.stringify({ error: "rate_limited", retry_after_seconds: 60 }));
      return;
    }
    let approvalId: string | null = null;
    if (capability?.approval_required) {
      try {
        approvalId = actorKeyId ? await consumeMcpApproval(actorKeyId, toolName!, requestArgs) : null;
      } catch {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "approval_store_unavailable" }));
        return;
      }
      if (!approvalId) {
        if (reviewReplyRequest && actorKeyId) {
          try {
            const request = await requestReviewReplyApproval(actorKeyId, requestArgs);
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.setHeader("Cache-Control", "no-store");
            res.writeHead(200);
            res.end(JSON.stringify({
              jsonrpc: "2.0",
              id: body && typeof body === "object" ? (body as { id?: unknown }).id ?? null : null,
              result: {
                content: [{ type: "text", text: request.status === "approved"
                  ? `approval_already_used: La solicitud ${request.id} ya fue aprobada y su permiso se usó. Comprueba el estado público de la reseña antes de solicitar otra aprobación.`
                  : `approval_pending: La respuesta a la reseña requiere aprobación individual. Solicitud ${request.id}, vigente hasta ${request.expires_at}. David puede revisar el texto exacto en Growth Control → Variables → Aprobaciones MCP. Una vez aprobada, repite esta herramienta con los mismos argumentos.` }],
                isError: true,
              },
            }));
            return;
          } catch (error) {
            res.writeHead(error instanceof Error && error.message === "invalid_approval_request" ? 400 : 503, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: error instanceof Error && error.message === "invalid_approval_request" ? "invalid_approval_request" : "approval_store_unavailable" }));
            return;
          }
        }
        res.writeHead(403, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "approval_required", tool: toolName, hint: "This action needs an exact, single-use server approval before it can run." }));
        return;
      }
    }
    if (capability && requiresMcpIdempotency(capability) && !idempotencyKey) {
      if (!actorKeyId) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "idempotency_key_required", tool: toolName, hint: "Set x-mcp-idempotency-key before invoking this non-idempotent operation." }));
        return;
      }
      idempotencyKey = serverGeneratedIdempotencyKey(actorKeyId, toolName!, { requestArgs, approvalId });
    }
    const trace = toolName ? (() => {
      const traceId = randomUUID();
      res.setHeader("x-mcp-trace-id", traceId);
      return {
        traceId,
        started: startMcpExecutionRun({
          trace_id: traceId,
          actor_key_id: actorKeyId ?? null,
          tool_name: toolName,
          operation: capability!.operation,
          args: redactExecutionArguments(body),
          idempotency_key_hash: idempotencyKey ? idempotencyKeyFingerprint(idempotencyKey) : undefined,
          request_fingerprint: idempotencyKey ? approvalRequestFingerprint(toolName, requestArgs) : undefined,
          approval_id: approvalId ?? undefined,
        }),
      };
    })() : undefined;
    let traceCreated = false;
    if (trace) {
      try {
        const start = await trace.started;
        traceCreated = start.created;
        if (!start.created) {
          res.setHeader("x-mcp-trace-id", start.trace_id);
          res.writeHead(start.same_request ? 409 : 422, { "Content-Type": "application/json" });
          res.end(JSON.stringify({
            error: start.same_request ? "idempotency_replay" : "idempotency_key_reused_with_different_request",
            trace_id: start.trace_id,
            status: start.status,
          }));
          return;
        }
      } catch {
        res.writeHead(503, { "Content-Type": "application/json", "Retry-After": "5" });
        res.end(JSON.stringify({ error: "execution_trace_unavailable", hint: "Retry with the same idempotency key." }));
        return;
      }
    }
    completeTrace = async () => {
      if (!trace || !traceCreated) return;
      await finishMcpExecutionRun({ trace_id: trace.traceId, ...executionTraceFinalState(res.statusCode) }).catch(() => undefined);
    };
  }

  const server = createServer({ bundle, actorKeyId, capabilityScopes, allowLegacyMutations });
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless mode
  });
  await server.connect(transport);

  try {
    await transport.handleRequest(req, res, body);
    await completeTrace?.();
  } catch (error) {
    await completeTrace?.();
    throw error;
  }
}

function headerString(h: string | string[] | undefined): string | undefined {
  if (!h) return undefined;
  return Array.isArray(h) ? h[0] : h;
}

function extractBearer(auth: string | undefined): string | undefined {
  if (!auth) return undefined;
  const m = auth.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : undefined;
}

function oauthResourceMetadataUrl(req: IncomingMessage): string {
  const host = headerString(req.headers.host) ?? "dataforseo-mcp-three.vercel.app";
  return `https://${host}/.well-known/oauth-protected-resource/mcp`;
}
