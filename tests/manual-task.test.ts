import assert from "node:assert/strict";
import test from "node:test";
import { manualTaskSchema } from "../src/manual-task.js";
import { sameBacklogIssue, titleSimilarity } from "../src/backlog-store.js";

test("manual task requires a responsible person, due date, material, and verification criteria", () => {
  const base = { title: "Revisar sitemap de Perú", description: "El sitemap tiene URLs pendientes de revisar", domain: "dnamusic.pe", category: "sitemap", priority: "alta", rationale: "Hay URLs sin cobertura verificada", material_ready: "Listado de URLs", expected_result: "Cobertura comprobada", acceptance_criteria: "Cada URL se inspecciona y registra", owner: "agent", due_date: "2026-12-30", effort_size: "S" };
  assert.equal(manualTaskSchema.safeParse(base).success, true);
  assert.equal(manualTaskSchema.safeParse({ ...base, owner: undefined }).success, false);
  assert.equal(manualTaskSchema.safeParse({ ...base, acceptance_criteria: undefined }).success, false);
});

test("cleanup candidate similarity groups word variants without matching unrelated tasks", () => {
  assert.ok(titleSimilarity("Revisar sitemap de Perú", "Revisar el sitemap de Perú") >= 0.75);
  assert.ok(titleSimilarity("Revisar sitemap de Perú", "Publicar video de canto") < 0.75);
});

test("cleanup groups the same issue across titles but keeps countries separate", () => {
  const audit = { domain: "latiendadeaudio.com", title: "Auditar implementación GA4 en La Tienda" };
  const diagnose = { domain: "latiendadeaudio.com", title: "Diagnosticar Analytics roto en la tienda" };
  assert.equal(sameBacklogIssue(audit, diagnose), true);
  assert.equal(sameBacklogIssue(audit, { ...diagnose, domain: "dnamusic.mx" }), false);
  assert.equal(sameBacklogIssue({ domain: "dnamusic.pe", title: "Auditar sitemap" }, { domain: "dnamusic.cl", title: "Auditar sitemap" }), false);
  assert.equal(sameBacklogIssue(audit, { domain: audit.domain, title: "Auditar backlinks sospechosos" }), false);
  assert.equal(sameBacklogIssue({ domain: audit.domain, title: "Auditar backlinks spam" }, { domain: audit.domain, title: "Outreach post-disavow para enlaces" }), false);
});
