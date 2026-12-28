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
