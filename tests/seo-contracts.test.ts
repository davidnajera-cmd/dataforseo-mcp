import assert from "node:assert/strict";
import test from "node:test";
import { buildBusinessListingsBody, buildDomainIntersectionBody, buildKeywordIdeasBody, buildLlmMentionsTopDomainsBody } from "../src/seo-contracts.js";

test("maps keyword ideas seed to DataForSEO keywords array", () => {
  assert.deepEqual(buildKeywordIdeasBody({ keyword: "escuela de musica", location_code: 2170 }), { keywords: ["escuela de musica"], location_code: 2170, language_code: "es", limit: 50 });
});
test("maps AI top-domains entities to the required target array", () => {
  assert.deepEqual(buildLlmMentionsTopDomainsBody({ keywords: ["escuela de musica", "curso dj"] }).target, [{ keyword: "escuela de musica" }, { keyword: "curso dj" }]);
});
test("maps a domain gap to target1 and target2", () => {
  assert.deepEqual(buildDomainIntersectionBody({ domain: "dnamusic.edu.co", competitors: ["example.edu.co"] }), { target1: "dnamusic.edu.co", target2: "example.edu.co", location_code: 2170, language_code: "es", limit: 100 });
  assert.throws(() => buildDomainIntersectionBody({ domain: "dnamusic.edu.co", competitors: ["one.co", "two.co"] }), /exactly one competitor/);
});
test("never silently drops a Business Listings location", () => {
  assert.throws(() => buildBusinessListingsBody({ keyword: "escuela", location_code: 2170 }), /location_coordinate/);
  assert.deepEqual(buildBusinessListingsBody({ keyword: "escuela", location_coordinate: "4.7110,-74.0721,10" }), { title: "escuela", description: "escuela", location_coordinate: "4.7110,-74.0721,10", limit: 20 });
});
