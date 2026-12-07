import assert from "node:assert/strict";
import test from "node:test";
import { rankingItemMatchesDomain } from "../src/snapshots/capture-rankings.js";

test("matches a direct ranking domain and subdomain", () => {
  assert.equal(rankingItemMatchesDomain({ domain: "dnamusic.edu.co" }, "dnamusic.edu.co"), true);
  assert.equal(rankingItemMatchesDomain({ domain: "www.dnamusic.edu.co" }, "dnamusic.edu.co"), true);
});

test("matches a Google redirect-wrapped ranking using its destination breadcrumb", () => {
  assert.equal(rankingItemMatchesDomain({
    domain: "google.com",
    url: "https://google.com/goto?url=opaque",
    breadcrumb: "https://dnamusic.edu.co › programas › produccion-musical",
  }, "dnamusic.edu.co"), true);
});

test("does not infer a domain from a title or lookalike host", () => {
  assert.equal(rankingItemMatchesDomain({ domain: "google.com", title: "dnamusic.edu.co" }, "dnamusic.edu.co"), false);
  assert.equal(rankingItemMatchesDomain({ breadcrumb: "https://notdnamusic.edu.co › page" }, "dnamusic.edu.co"), false);
});
