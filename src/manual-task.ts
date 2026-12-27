import { z } from "zod";
import { getBacklogTask, upsertProposedTasks, type ProposedTask } from "./backlog-store.js";

export const manualTaskSchema = z.object({
  title: z.string().trim().min(8).max(180),
  description: z.string().trim().min(20).max(4000),
  domain: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/),
  category: z.enum(["technical", "tecnico", "migracion", "on-page", "content", "social", "link-building", "ai-optimization", "schema", "sitemap", "ctr", "indexacion", "seo-local", "performance", "ecommerce", "llm-visibility"]),
  priority: z.enum(["alta", "media", "baja"]),
  rationale: z.string().trim().min(10).max(2000),
  material_ready: z.string().trim().min(5).max(4000),
  expected_result: z.string().trim().min(5).max(1000),
  acceptance_criteria: z.string().trim().min(10).max(2000),
  owner: z.enum(["agent", "David", "desarrollo", "leydisherrera@dnamusic.edu.co"]),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value, "Invalid due date"),
  effort_size: z.enum(["S", "M", "L"]),
  evidence: z.record(z.string(), z.unknown()).default({}),
});

export async function createManualTask(raw: unknown) {
  const input = manualTaskSchema.parse(raw);
  const task: ProposedTask = {
    signature_key: `manual::${input.title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").slice(0, 120)}`,
    title: input.title,
    description: `${input.description}\n\nMaterial listo: ${input.material_ready}`,
    domain: input.domain,
    category: input.category,
    priority: input.priority,
    rationale: input.rationale,
    impact_expected: input.expected_result,
    data_sources: input.evidence,
    source_type: "manual",
    owner: input.owner,
    due_date: input.due_date,
    effort_size: input.effort_size,
    acceptance_criteria: input.acceptance_criteria,
  };
  const result = await upsertProposedTasks([task], { maxNewInserts: 1 });
  const id = result.ids[0];
  return { ...result, task: id ? await getBacklogTask(id) : null };
}
