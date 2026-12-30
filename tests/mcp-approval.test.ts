import assert from "node:assert/strict";
import test from "node:test";
import { approvalRequestFingerprint, serverGeneratedIdempotencyKey } from "../src/mcp-execution-trace.js";
import { createMcpApproval, isValidReviewReplyRequest } from "../src/mcp-approval-store.js";

test("an approval binds the exact tool and arguments regardless of key order", () => {
  const a = approvalRequestFingerprint("backlog_create", { title: "Test", owner: "agent" });
  assert.equal(a, approvalRequestFingerprint("backlog_create", { owner: "agent", title: "Test" }));
  assert.notEqual(a, approvalRequestFingerprint("backlog_create", { title: "Changed", owner: "agent" }));
  assert.notEqual(a, approvalRequestFingerprint("backlog_assign", { title: "Test", owner: "agent" }));
});

test("a new approval permits an intentional repeat while one grant has a stable retry key", () => {
  const request = { requestArgs: { title: "Test" }, approvalId: "grant-one" };
  assert.equal(serverGeneratedIdempotencyKey(12, "backlog_create", request), serverGeneratedIdempotencyKey(12, "backlog_create", request));
  assert.notEqual(serverGeneratedIdempotencyKey(12, "backlog_create", request), serverGeneratedIdempotencyKey(12, "backlog_create", { ...request, approvalId: "grant-two" }));
});

test("unreviewed future tools cannot receive an approval grant", async () => {
  await assert.rejects(createMcpApproval({ actorKeyId: 1, tool: "zernio_future_publish", args: {}, reason: "Specific review", expiresMinutes: 15 }), /invalid_approval_request/);
});

test("only a complete, bounded Google review reply can enter the approval queue", () => {
  assert.equal(isValidReviewReplyRequest({ review_id: "review-1", comment: "Gracias por escribirnos." }), true);
  for (const args of [
    {}, { review_id: "review-1", comment: " " }, { review_id: "review-1", comment: "ok", unexpected: true },
    { review_id: "review-1", comment: "x".repeat(4097) }, { review_id: 4, comment: "ok" },
  ]) assert.equal(isValidReviewReplyRequest(args), false);
});
