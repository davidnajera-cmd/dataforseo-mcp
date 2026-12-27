import assert from "node:assert/strict";
import test from "node:test";
import { dataForSeoAccountSummary } from "../src/tools-system-health.js";

test("health extracts only account balance and expiry dates", () => {
  assert.deepEqual(dataForSeoAccountSummary({ tasks: [{ status_code: 20000, result: [{ login: "secret", money: { balance: 12, limits: { private: "hidden" } }, backlinks_subscription_expiry_date: "2027-01-01" }] }] }), {
    balance_usd: 12, backlinks_subscription_expiry_date: "2027-01-01", llm_mentions_subscription_expiry_date: null,
  });
  assert.throws(() => dataForSeoAccountSummary({ tasks: [{ status_code: 40000 }] }));
});
