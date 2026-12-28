import assert from "node:assert/strict";
import { test } from "node:test";
import { generateHeuristicTasks, type CollectorPayload } from "../src/agent/heuristic-tasks.js";

const empty: CollectorPayload = {
  domain: "dnamusic.pe", country: "pe", uses_dna_catalog: false,
  gsc_opportunities: [], gsc_movers_60d: { gainers: [], losers: [] },
  backlinks: null, backlinks_anchors: null, rankings_snapshot: null,
  llm_visibility: [], traffic_trend_28d: { gsc: [], ga4: [] }, sitemaps: [],
  source_status: {
    gsc_opportunities: { status: "no_data" },
    gsc_movers_60d: { status: "no_data" },
    traffic_trend_28d: { status: "no_data" },
  },
};

test("collector failure cannot become a zero-data setup conclusion", () => {
  assert.ok(generateHeuristicTasks(empty).some((task) => task.signature_key === "heuristic::setup_indexing::dnamusic.pe"));
  const failed: CollectorPayload = {
    ...empty,
    gsc_opportunities: null,
    source_status: { ...empty.source_status, gsc_opportunities: { status: "failed", reason: "GSC 503" } },
  };
  assert.equal(generateHeuristicTasks(failed).some((task) => task.signature_key === "heuristic::setup_indexing::dnamusic.pe"), false);
  assert.equal(failed.source_status?.gsc_opportunities.reason, "GSC 503");
});
