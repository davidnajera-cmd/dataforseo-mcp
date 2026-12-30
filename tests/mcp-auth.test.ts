import assert from "node:assert/strict";
import test from "node:test";
import { canRequestReviewReplyApproval, isMcpApiKeyRequired, isMcpRateLimitExceeded, isMcpToolAuthorized, isUnauthenticatedConnectorProtocolRequest } from "../api/mcp.js";

test("requires an API key for the default MCP endpoint", () => {
  assert.equal(isMcpApiKeyRequired(undefined), true);
});

test("requires an API key for every bundle", () => {
  assert.equal(isMcpApiKeyRequired("seo"), true);
  assert.equal(isMcpApiKeyRequired("research"), true);
});

test("rejects MCP requests that exceed the per-key minute quota", () => {
  assert.equal(isMcpRateLimitExceeded(61), true);
  assert.equal(isMcpRateLimitExceeded(60), false);
});

test("recognizes non-executable connector protocol traffic", () => {
  assert.equal(isUnauthenticatedConnectorProtocolRequest({ method: "initialize" }), true);
  assert.equal(isUnauthenticatedConnectorProtocolRequest({ method: "tools/list" }), true);
  assert.equal(isUnauthenticatedConnectorProtocolRequest({ method: "notifications/initialized" }), true);
  assert.equal(isUnauthenticatedConnectorProtocolRequest({ method: "tools/call" }), false);
  assert.equal(isUnauthenticatedConnectorProtocolRequest(undefined), false);
});

test("enforces granular capability scopes before a sensitive tool call", () => {
  assert.equal(isMcpToolAuthorized("gsc_sitemaps_submit", ["gsc:read"], false), false);
  assert.equal(isMcpToolAuthorized("gsc_sitemaps_submit", ["gsc:sitemap:write"], false), true);
  assert.equal(isMcpToolAuthorized("gsc_sitemaps_submit", [], true), true);
});

test("only the reviewed Google reply can request an exact approval from Claude", () => {
  assert.equal(canRequestReviewReplyApproval("zernio_googlebusiness_review_reply_upsert", "claude"), true);
  assert.equal(canRequestReviewReplyApproval("zernio_ads_boost_post", "claude"), false);
  assert.equal(canRequestReviewReplyApproval("zernio_googlebusiness_review_reply_delete", "claude"), false);
  assert.equal(canRequestReviewReplyApproval("zernio_googlebusiness_review_reply_upsert", "seo"), false);
});
