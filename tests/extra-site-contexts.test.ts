import assert from "node:assert/strict";
import test from "node:test";
import { parseExtraSiteContexts } from "../src/site-context-registry.js";

test("new market configuration is validated before collection", () => {
  assert.deepEqual(parseExtraSiteContexts('[{"domain":"example.pe","countryCode":"pe","locationCode":2604,"gscProperty":"https://example.pe/","ga4PropertyId":null}]'), [
    { domain: "example.pe", countryCode: "pe", locationCode: 2604, gscProperty: "https://example.pe/", ga4PropertyId: null },
  ]);
  assert.throws(() => parseExtraSiteContexts('[{"domain":"example.pe","countryCode":"pe","locationCode":2604,"gscProperty":"https://other.pe/"}]'));
});
