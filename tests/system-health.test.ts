import assert from "node:assert/strict";
import test from "node:test";
import { dataForSeoAccountSummary, scrapeGraphCreditsSummary, serpApiAccountSummary } from "../src/tools-system-health.js";

test("health extracts only account spending, balance warning and expiry dates", () => {
  assert.deepEqual(dataForSeoAccountSummary({ tasks: [{ status_code: 20000, result: [{ login: "secret", money: { balance: 12, statistics: { day: { total: 2.5 } }, limits: { private: "hidden" } }, backlinks_subscription_expiry_date: "2027-01-01" }] }] }), {
    balance_usd: 12, spent_today_usd: 2.5, balance_warning: true, backlinks_subscription_expiry_date: "2027-01-01", llm_mentions_subscription_expiry_date: null,
  });
  assert.throws(() => dataForSeoAccountSummary({ tasks: [{ status_code: 40000 }] }));
});

test("health reports provider usage without leaking account fields", () => {
  assert.deepEqual(serpApiAccountSummary({ api_key: "secret", this_month_usage: 164, total_searches_left: 86, plan_renewal_date: "2027-01-03" }),
    { used_this_month: 164, remaining_searches: 86, renewal_date: "2027-01-03", balance_warning: false });
  assert.deepEqual(scrapeGraphCreditsSummary({ remaining: 9970, used: 6823, jobs: { private: "hidden" } }),
    { used_credits: 6823, remaining_credits: 9970, balance_warning: false });
  assert.throws(() => serpApiAccountSummary({ error: "invalid key" }));
  assert.throws(() => scrapeGraphCreditsSummary({}));
});
