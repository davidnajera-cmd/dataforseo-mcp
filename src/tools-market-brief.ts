import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { loadConfiguredSiteContexts } from "./site-context-registry.js";
import { getLatestBacklinks, getLatestDomainRankings, getLatestLlmVisibility, getLatestTrafficSnapshot } from "./persistence-store.js";
import { listBacklog } from "./backlog-store.js";

function evidence(source: string, result: PromiseSettledResult<unknown>) {
  if (result.status === "rejected") return { source, state: "failed", error: result.reason instanceof Error ? result.reason.message : "unknown" };
  if (result.value === null || (Array.isArray(result.value) && result.value.length === 0)) return { source, state: "no_data" };
  const value = result.value as { date?: string; snapshot_date?: string };
  return { source, state: "measured", data_date: value.date ?? value.snapshot_date ?? (Array.isArray(value) ? value[0]?.snapshot_date : null), data: result.value };
}

export function registerMarketBriefTools(server: McpServer) {
  server.tool(
    "seo_market_brief",
    "Read a compact, country-specific evidence brief from persisted SEO data and pending tasks. No DeepSeek or Anthropic API is called. Distinguishes measured, no_data, and failed sources.",
    { country_code: z.string().length(2).optional(), domain: z.string().optional() },
    async ({ country_code, domain }) => {
      const sites = (await loadConfiguredSiteContexts()).filter((site) => (!country_code || site.countryCode === country_code) && (!domain || site.domain === domain));
      const briefs = await Promise.all(sites.map(async (site) => {
        const sources = await Promise.allSettled([
          getLatestTrafficSnapshot(site.domain, "gsc"),
          getLatestTrafficSnapshot(site.domain, "ga4"),
          getLatestDomainRankings(site.domain),
          getLatestBacklinks(site.domain),
          getLatestLlmVisibility(site.domain),
          listBacklog({ domain: site.domain, status: "pendiente", limit: 5 }).then((rows) => rows.map((task) => ({ id: task.id, title: task.title, priority: task.priority, owner: task.owner, due_date: task.due_date }))),
        ]);
        return {
          country: site.countryCode,
          domain: site.domain,
          location_code: site.locationCode,
          sources: ["gsc", "ga4", "rankings", "backlinks", "ai_visibility", "pending_tasks"].map((name, index) => evidence(name, sources[index])),
        };
      }));
      return { content: [{ type: "text" as const, text: JSON.stringify({ generated_at: new Date().toISOString(), sites: briefs, note: "Claude puede analizar esta evidencia directamente; no requiere las APIs de DeepSeek o Anthropic." }) }] };
    }
  );
}
