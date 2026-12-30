import assert from "node:assert/strict";
import test from "node:test";
import {
  authorizeMcpToolCall,
  getMcpToolCapability,
  listMcpCapabilities,
  preflightMcpToolCall,
  requiresMcpIdempotency,
  searchMcpCapabilities,
} from "../src/mcp-capabilities.js";

test("describes read-only tools with freshness and no approval requirement", () => {
  const capability = getMcpToolCapability("gsc_search_analytics_query");

  assert.deepEqual(capability, {
    tool: "gsc_search_analytics_query",
    operation: "read",
    capability: "gsc:read",
    approval_required: false,
    idempotent: true,
    freshness: "live",
    cost_tier: "included",
  });
});

test("classifies billed external lookups as approval-gated dispatches", () => {
  for (const tool of [
    "serpapi_google_search",
    "serpapi_bing_search",
    "keywords_google_search_volume_live",
    "domain_whois",
    "scrapegraph_smartscraper",
    "scrapegraph_searchscraper",
    "scrapegraph_markdownify",
  ]) {
    const capability = getMcpToolCapability(tool);
    assert.equal(capability.operation, "paid_dispatch", tool);
    assert.equal(capability.capability, "research:paid_dispatch", tool);
    assert.equal(capability.approval_required, true, tool);
    assert.equal(requiresMcpIdempotency(capability), true, tool);
  }
  assert.equal(getMcpToolCapability("scrapegraph_crawl_status").operation, "read");
  assert.equal(getMcpToolCapability("ga4_run_report").operation, "read");
});

test("unknown tools fail closed while known local reports remain readable", () => {
  for (const tool of [
    "gtm_containers_list",
    "site_verification_list", "redirect_chain_check", "competitor_domain_gap",
    "seo_workflow_playbook", "pagespeed_analyze_url", "keyword_cluster_builder", "onpage_pages",
  ]) {
    const capability = getMcpToolCapability(tool);
    assert.equal(capability.operation, "read", tool);
    assert.equal(requiresMcpIdempotency(capability), false, tool);
  }
  for (const tool of ["onpage_task_post", "business_data_task_post", "snapshot_run_now", "backlog_update_status", "keyword_universe_add", "bing_submit_url", "zernio_new_future_operation"]) {
    assert.notEqual(getMcpToolCapability(tool).operation, "read", tool);
  }
});

test("classifies historical listings as reads without an idempotency header", () => {
  const capability = getMcpToolCapability("keyword_universe_list");
  assert.equal(capability.operation, "read");
  assert.equal(capability.capability, "history:read");
  assert.equal(capability.approval_required, false);
  assert.equal(capability.idempotent, true);
  assert.equal(requiresMcpIdempotency(capability), false);
});

test("keeps job-creating crawls protected as paid dispatches", () => {
  const capability = getMcpToolCapability("scrapegraph_crawl_start");
  assert.equal(capability.operation, "paid_dispatch");
  assert.equal(capability.capability, "research:paid_dispatch");
  assert.equal(capability.approval_required, true);
  assert.equal(requiresMcpIdempotency(capability), true);
});

test("keeps the synchronous on-page crawl protected because it posts a provider task", () => {
  const capability = getMcpToolCapability("onpage_full_crawl_sync");
  assert.equal(capability.operation, "paid_dispatch");
  assert.equal(capability.capability, "research:paid_dispatch");
  assert.equal(capability.approval_required, true);
  assert.equal(requiresMcpIdempotency(capability), true);
});

test("requires an explicit granular capability for sensitive tool calls", () => {
  assert.deepEqual(
    authorizeMcpToolCall("gsc_sitemaps_submit", ["gsc:read"], false),
    { allowed: false, reason: "capability_scope_required", required_capability: "gsc:sitemap:write" }
  );
  assert.deepEqual(
    authorizeMcpToolCall("gsc_sitemaps_submit", ["gsc:sitemap:write"], false),
    { allowed: true }
  );
});

test("always permits authenticated access to safe MCP discovery and recovery tools", () => {
  assert.deepEqual(authorizeMcpToolCall("mcp_tool_preflight", ["gsc:read"], false), { allowed: true });
  assert.deepEqual(authorizeMcpToolCall("mcp_execution_status", ["gsc:read"], false), { allowed: true });
});

test("treats paid dispatch as a separately scoped operation", () => {
  const capability = getMcpToolCapability("apify_run_actor");
  assert.equal(capability.operation, "paid_dispatch");
  assert.equal(capability.capability, "research:paid_dispatch");
  assert.equal(capability.approval_required, true);
});

test("requires paid-dispatch scope and idempotency for Gemini video analysis", () => {
  const capability = getMcpToolCapability("video_evidence_analyze");
  assert.equal(capability.operation, "paid_dispatch");
  assert.equal(capability.capability, "research:paid_dispatch");
  assert.equal(requiresMcpIdempotency(capability), true);
  assert.deepEqual(authorizeMcpToolCall("video_evidence_analyze", ["history:read"], false), {
    allowed: false, reason: "capability_scope_required", required_capability: "research:paid_dispatch"
  });
});

test("protects a full SEO crawl as a paid dispatch while keeping scorecards read-only", () => {
  const crawl = getMcpToolCapability("seo_audit_start");
  assert.equal(crawl.operation, "paid_dispatch");
  assert.equal(crawl.capability, "research:paid_dispatch");
  assert.equal(requiresMcpIdempotency(crawl), true);
  const scorecard = getMcpToolCapability("seo_audit_scorecard");
  assert.equal(scorecard.operation, "read");
  assert.equal(scorecard.capability, "seo:read");
});

test("never classifies social publication as a read-only capability", () => {
  const capability = getMcpToolCapability("zernio_posts_create");
  assert.equal(capability.operation, "write");
  assert.equal(capability.capability, "social:publish");
  assert.equal(capability.approval_required, true);
});

test("an authorized Claude connector can reply directly while retries remain protected", () => {
  const capability = getMcpToolCapability("zernio_googlebusiness_review_reply_upsert");
  assert.equal(capability.operation, "write");
  assert.equal(capability.capability, "social:publish");
  assert.equal(capability.approval_required, false);
  assert.equal(requiresMcpIdempotency(capability), true);
  assert.equal(preflightMcpToolCall(capability.tool, ["*"]).allowed, true);
  assert.equal(preflightMcpToolCall(capability.tool, ["seo:read"]).allowed, false);
});

test("preflight reports cost, approval and scope before an agent calls a tool", () => {
  assert.deepEqual(
    preflightMcpToolCall("apify_run_actor", ["research:paid_dispatch"]),
    {
      allowed: false,
      tool: "apify_run_actor",
      operation: "paid_dispatch",
      required_capability: "research:paid_dispatch",
      approval_required: true,
      idempotent: false,
      idempotency_required: true,
      freshness: "live",
      cost_tier: "variable",
      reason: "approval_required",
    }
  );
});

test("requires idempotency for every side effect", () => {
  assert.equal(requiresMcpIdempotency(getMcpToolCapability("apify_run_actor")), true);
  assert.equal(requiresMcpIdempotency(getMcpToolCapability("zernio_posts_create")), true);
  assert.equal(requiresMcpIdempotency(getMcpToolCapability("gsc_sitemaps_submit")), true);
});

test("lists capabilities without exposing write tools in a read-only filter", () => {
  const tools = listMcpCapabilities({ operation: "read" });
  assert.ok(tools.some((tool) => tool.tool === "gsc_search_analytics_query"));
  assert.ok(!tools.some((tool) => tool.tool === "gsc_sitemaps_submit"));
});

test("searches capabilities for agent tool discovery", () => {
  const results = searchMcpCapabilities("sitemap write");
  assert.deepEqual(results.map((tool) => tool.tool), ["gsc_sitemaps_delete", "gsc_sitemaps_submit"]);
});

test("catalog can describe the actual registered tools instead of a stale manual list", () => {
  const tools = listMcpCapabilities({}, ["gsc_sites_list", "pagespeed_analyze_url", "backlog_list"]);
  assert.deepEqual(tools.map((tool) => tool.tool), ["backlog_list", "gsc_sites_list", "pagespeed_analyze_url"]);
});
