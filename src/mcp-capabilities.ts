import { ACTION_TOOL_NAMES, PAID_TOOL_NAMES, READ_TOOL_NAMES } from "./mcp-tool-inventory.js";

export type McpOperation = "read" | "write" | "paid_dispatch" | "workflow_run";
export type McpFreshness = "live" | "historical" | "static";
export type McpCostTier = "included" | "variable" | "paid";

export type McpToolCapability = {
  tool: string;
  operation: McpOperation;
  capability: string;
  approval_required: boolean;
  idempotent: boolean;
  freshness: McpFreshness;
  cost_tier: McpCostTier;
};

type CapabilityOverride = Omit<McpToolCapability, "tool">;

const READ_GSC: CapabilityOverride = {
  operation: "read", capability: "gsc:read", approval_required: false,
  idempotent: true, freshness: "live", cost_tier: "included",
};

const READ_SEO: CapabilityOverride = {
  operation: "read", capability: "seo:read", approval_required: false,
  idempotent: true, freshness: "live", cost_tier: "variable",
};

const OVERRIDES: Record<string, CapabilityOverride> = {
  mcp_capabilities_list: {
    operation: "read", capability: "mcp:read", approval_required: false,
    idempotent: true, freshness: "static", cost_tier: "included",
  },
  mcp_capabilities_search: {
    operation: "read", capability: "mcp:read", approval_required: false,
    idempotent: true, freshness: "static", cost_tier: "included",
  },
  mcp_tool_preflight: {
    operation: "read", capability: "mcp:read", approval_required: false,
    idempotent: true, freshness: "static", cost_tier: "included",
  },
  mcp_execution_status: {
    operation: "read", capability: "mcp:read", approval_required: false,
    idempotent: true, freshness: "live", cost_tier: "included",
  },
  mcp_system_health: {
    operation: "read", capability: "mcp:read", approval_required: false,
    idempotent: true, freshness: "live", cost_tier: "included",
  },
  seo_market_brief: {
    operation: "read", capability: "history:read", approval_required: false,
    idempotent: true, freshness: "historical", cost_tier: "included",
  },
  backlog_cleanup_preview: {
    operation: "read", capability: "history:read", approval_required: false,
    idempotent: true, freshness: "historical", cost_tier: "included",
  },
  gsc_sitemaps_submit: {
    operation: "write", capability: "gsc:sitemap:write", approval_required: true,
    idempotent: true, freshness: "live", cost_tier: "included",
  },
  gsc_sitemaps_delete: {
    operation: "write", capability: "gsc:sitemap:write", approval_required: true,
    idempotent: true, freshness: "live", cost_tier: "included",
  },
  gsc_sites_add: {
    operation: "write", capability: "gsc:property:write", approval_required: true,
    idempotent: true, freshness: "live", cost_tier: "included",
  },
  gsc_sites_delete: {
    operation: "write", capability: "gsc:property:write", approval_required: true,
    idempotent: true, freshness: "live", cost_tier: "included",
  },
  gsc_url_request_indexing: {
    operation: "write", capability: "gsc:indexing:write", approval_required: true,
    idempotent: true, freshness: "live", cost_tier: "included",
  },
  gsc_bulk_request_indexing: {
    operation: "write", capability: "gsc:indexing:write", approval_required: true,
    idempotent: true, freshness: "live", cost_tier: "included",
  },
  apify_run_actor: {
    operation: "paid_dispatch", capability: "research:paid_dispatch", approval_required: true,
    idempotent: false, freshness: "live", cost_tier: "variable",
  },
  video_evidence_analyze: {
    operation: "paid_dispatch", capability: "research:paid_dispatch", approval_required: true,
    idempotent: false, freshness: "live", cost_tier: "variable",
  },
  video_evidence_get: {
    operation: "read", capability: "history:read", approval_required: false,
    idempotent: true, freshness: "historical", cost_tier: "included",
  },
  video_geo_brief: {
    operation: "read", capability: "history:read", approval_required: false,
    idempotent: true, freshness: "historical", cost_tier: "included",
  },
  seo_audit_start: {
    operation: "paid_dispatch", capability: "research:paid_dispatch", approval_required: true,
    idempotent: false, freshness: "live", cost_tier: "variable",
  },
  onpage_full_crawl_sync: {
    operation: "paid_dispatch", capability: "research:paid_dispatch", approval_required: true,
    idempotent: false, freshness: "live", cost_tier: "variable",
  },
  seo_audit_scorecard: {
    operation: "read", capability: "seo:read", approval_required: false,
    idempotent: true, freshness: "static", cost_tier: "included",
  },
  seo_consultant_review: {
    operation: "read", capability: "seo:read", approval_required: false,
    idempotent: true, freshness: "static", cost_tier: "included",
  },
  agent_run_now: {
    operation: "workflow_run", capability: "agent:run", approval_required: true,
    idempotent: false, freshness: "live", cost_tier: "paid",
  },
  backlog_slack_sync_now: {
    operation: "write", capability: "backlog:sync", approval_required: true,
    idempotent: false, freshness: "live", cost_tier: "included",
  },
};

const KNOWN_READ_TOOLS = [
  "gsc_search_analytics_query",
  "gsc_keyword_opportunities",
  "gsc_search_analytics_compare",
  "gsc_site_health_report",
  "gsc_url_inspection",
  "gsc_sites_list",
  "gsc_sitemaps_list",
  "gsc_sitemaps_get",
  "gsc_indexing_coverage_report",
];

const VALID_CAPABILITY_SCOPES = new Set([
  "*", "gsc:read", "gsc:sitemap:write", "gsc:property:write", "gsc:indexing:write",
  "research:paid_dispatch", "agent:run", "backlog:sync", "history:read", "seo:read", "growth:read", "mcp:read",
  "social:publish", "ads:boost", "backlog:write", "local:write", "mutation:generic",
]);

export function isValidMcpCapabilityScope(value: unknown): value is string {
  return typeof value === "string" && VALID_CAPABILITY_SCOPES.has(value);
}

/**
 * Describes the operational contract of a tool before an agent invokes it.
 * Unknown tools fail closed as a generic write: new provider integrations
 * cannot silently inherit read-only authorization.
 */
export function getMcpToolCapability(tool: string): McpToolCapability {
  const override = OVERRIDES[tool];
  if (override) return { tool, ...override };
  if (ACTION_TOOL_NAMES.has(tool)) {
    if (tool === "zernio_ads_boost_post") return { tool, operation: "write", capability: "ads:boost", approval_required: true, idempotent: false, freshness: "live", cost_tier: "variable" };
    if (tool.startsWith("zernio_")) return { tool, operation: "write", capability: "social:publish", approval_required: true, idempotent: false, freshness: "live", cost_tier: "included" };
    if (tool.startsWith("backlog_")) return { tool, operation: "write", capability: "backlog:write", approval_required: true, idempotent: false, freshness: "live", cost_tier: "included" };
    if (tool.startsWith("gsc_")) return { tool, operation: "write", capability: tool.includes("sitemap") ? "gsc:sitemap:write" : "gsc:indexing:write", approval_required: true, idempotent: false, freshness: "live", cost_tier: "included" };
    if (tool === "site_verification_verify") return { tool, operation: "write", capability: "gsc:property:write", approval_required: true, idempotent: false, freshness: "live", cost_tier: "included" };
    if (tool === "snapshot_run_now") return { tool, operation: "workflow_run", capability: "agent:run", approval_required: true, idempotent: false, freshness: "live", cost_tier: "variable" };
    if (tool === "gbp_backfill_now") return { tool, operation: "write", capability: "local:write", approval_required: true, idempotent: false, freshness: "live", cost_tier: "included" };
    if (/^(?:serp_|onpage_|business_|merchant_|scrapegraph_)/.test(tool)) return { tool, operation: "paid_dispatch", capability: "research:paid_dispatch", approval_required: true, idempotent: false, freshness: "live", cost_tier: "variable" };
    return { tool, operation: "write", capability: "mutation:generic", approval_required: true, idempotent: false, freshness: "live", cost_tier: "included" };
  }
  if (PAID_TOOL_NAMES.has(tool)) return { tool, operation: "paid_dispatch", capability: "research:paid_dispatch", approval_required: true, idempotent: false, freshness: "live", cost_tier: "variable" };
  if (READ_TOOL_NAMES.has(tool)) {
    if (tool.startsWith("gsc_")) return { tool, ...READ_GSC };
    const capability = /^(?:history_|snapshot_|keyword_universe_|agent_runs_|backlog_)/.test(tool) ? "history:read" : tool.startsWith("zernio_") ? "growth:read" : "seo:read";
    return { tool, operation: "read", capability, approval_required: false, idempotent: true, freshness: capability === "history:read" ? "historical" : "live", cost_tier: "included" };
  }
  // Unknown tools have no implicit read privilege, regardless of provider prefix.
  return { tool, operation: "write", capability: "mutation:generic", approval_required: true, idempotent: false, freshness: "live", cost_tier: "variable" };
}

/**
 * Paid dispatches and non-idempotent writes must carry a caller-generated
 * idempotency key. This prevents a retrying agent from creating duplicate
 * provider jobs, publications, or workflow runs.
 */
export function requiresMcpIdempotency(capability: McpToolCapability): boolean {
  return capability.operation !== "read";
}

export function listMcpCapabilities(filter: { operation?: McpOperation } = {}, registeredNames?: readonly string[]): McpToolCapability[] {
  const names = registeredNames ?? [...KNOWN_READ_TOOLS, ...Object.keys(OVERRIDES)];
  return names
    .map(getMcpToolCapability)
    .filter((capability) => !filter.operation || capability.operation === filter.operation)
    .sort((a, b) => a.tool.localeCompare(b.tool));
}

export function searchMcpCapabilities(query: string, registeredNames?: readonly string[]): McpToolCapability[] {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return listMcpCapabilities({}, registeredNames);
  return listMcpCapabilities({}, registeredNames).filter((capability) => {
    const haystack = `${capability.tool} ${capability.operation} ${capability.capability}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

export function authorizeMcpToolCall(
  tool: string,
  capabilityScopes: readonly string[],
  allowLegacyMutations: boolean
): { allowed: true } | { allowed: false; reason: "capability_scope_required"; required_capability: string } {
  const capability = getMcpToolCapability(tool);
  // These tools expose only static contracts or the caller's own safe trace
  // metadata. They must remain callable so a narrowly scoped agent can
  // discover its permissions and recover from a timeout.
  if (capability.capability === "mcp:read") return { allowed: true };
  if (capabilityScopes.includes("*") || capabilityScopes.includes(capability.capability)) return { allowed: true };
  if (capabilityScopes.length === 0 && capability.operation === "read") return { allowed: true };
  if (capabilityScopes.length === 0 && allowLegacyMutations) return { allowed: true };
  return { allowed: false, reason: "capability_scope_required", required_capability: capability.capability };
}

export function preflightMcpToolCall(tool: string, capabilityScopes: readonly string[], allowLegacyMutations = false) {
  const capability = getMcpToolCapability(tool);
  const authorization = authorizeMcpToolCall(tool, capabilityScopes, allowLegacyMutations);
  const allowed = authorization.allowed && !capability.approval_required;
  // A reviewed, one-use approval can authorize this exact reply even for a read-scoped connector.
  const reviewReplyApproval = tool === "zernio_googlebusiness_review_reply_upsert";
  return {
    allowed,
    tool: capability.tool,
    operation: capability.operation,
    required_capability: capability.capability,
    approval_required: capability.approval_required,
    idempotent: capability.idempotent,
    idempotency_required: requiresMcpIdempotency(capability),
    freshness: capability.freshness,
    cost_tier: capability.cost_tier,
    ...(reviewReplyApproval ? { reason: "approval_required", approval_path: "Call this tool to create a pending request; approve its exact text in Growth Control > Variables > Aprobaciones MCP, then retry the same arguments." }
      : authorization.allowed ? capability.approval_required ? { reason: "approval_required" } : {} : { reason: authorization.reason }),
  };
}
