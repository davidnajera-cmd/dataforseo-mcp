import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "../src/server.js";
import { getMcpToolCapability } from "../src/mcp-capabilities.js";
import { ACTION_TOOL_NAMES, PAID_TOOL_NAMES, READ_TOOL_NAMES } from "../src/mcp-tool-inventory.js";

test("every registered tool has a reviewed, disjoint policy", () => {
  const names = Object.keys((createServer({ bundle: "full" }) as unknown as { _registeredTools: Record<string, unknown> })._registeredTools);
  assert.equal(names.length, 370);
  for (const name of names) {
    assert.equal(Number(ACTION_TOOL_NAMES.has(name)) + Number(PAID_TOOL_NAMES.has(name)) + Number(READ_TOOL_NAMES.has(name)), 1, name);
    const capability = getMcpToolCapability(name);
    assert.equal(capability.operation === "read", READ_TOOL_NAMES.has(name), name);
    assert.equal(capability.approval_required, !READ_TOOL_NAMES.has(name), name);
  }
});

test("publishing, review replies, ad boosts, sitemap changes, and paid jobs never become reads", () => {
  for (const name of [
    "zernio_instagram_post_feed", "zernio_instagram_post_carousel", "zernio_instagram_post_reel", "zernio_instagram_post_story",
    "zernio_tiktok_post_video", "zernio_tiktok_post_photo_carousel", "zernio_linkedin_post_text", "zernio_linkedin_post_document",
    "zernio_youtube_post_video", "zernio_googlebusiness_review_reply_upsert", "zernio_ads_boost_post",
    "gsc_submit_sitemap_and_verify", "serp_google_organic_task_post",
  ]) {
    const capability = getMcpToolCapability(name);
    assert.notEqual(capability.operation, "read", name);
    assert.equal(capability.approval_required, true, name);
    assert.equal(capability.idempotent, false, name);
  }
});

test("preflight uses authenticated scopes, not scopes claimed by the caller", async () => {
  const preflight = (scopes: string[], allowLegacyMutations = false) => {
    const server = createServer({ bundle: "full", capabilityScopes: scopes, allowLegacyMutations }) as unknown as {
      _registeredTools: Record<string, { handler: (args: unknown) => Promise<{ content: Array<{ text: string }> }> }>;
    };
    return server._registeredTools.mcp_tool_preflight.handler;
  };
  const tool = "zernio_googlebusiness_review_reply_upsert";
  const full = JSON.parse((await preflight(["*"])({ tool, capability_scopes: [] })).content[0].text);
  assert.equal(full.reason, "approval_required");
  assert.equal(full.required_capability, "social:publish");
  const limited = JSON.parse((await preflight(["seo:read"])({ tool, capability_scopes: ["*"] })).content[0].text);
  assert.equal(limited.reason, "approval_required");
  assert.equal(limited.allowed, false);
  const boost = JSON.parse((await preflight(["seo:read"])({ tool: "zernio_ads_boost_post", capability_scopes: ["*"] })).content[0].text);
  assert.equal(boost.reason, "capability_scope_required");
  const legacy = JSON.parse((await preflight([], true)({ tool })).content[0].text);
  assert.equal(legacy.reason, "approval_required");
});
