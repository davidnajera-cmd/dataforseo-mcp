import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { get } from "./dataforseo-client.js";
import { gscGet } from "./gsc-client.js";
import { getPersistenceSql } from "./persistence-store.js";
import { listAgentRuns } from "./backlog-store.js";
import { getRuntimeVariable } from "./runtime-config.js";
import { loadConfiguredSiteContexts } from "./site-context-registry.js";

export function dataForSeoAccountSummary(raw: unknown) {
  const task = (raw as { tasks?: Array<{ status_code?: number; result?: Array<{ money?: { balance?: number }; backlinks_subscription_expiry_date?: string; llm_mentions_subscription_expiry_date?: string }> }> })?.tasks?.[0];
  if (task?.status_code !== 20000 || !task.result?.[0]) throw new Error(`DataForSEO account status ${task?.status_code ?? "unknown"}`);
  const account = task.result[0];
  return {
    balance_usd: account.money?.balance ?? null,
    backlinks_subscription_expiry_date: account.backlinks_subscription_expiry_date ?? null,
    llm_mentions_subscription_expiry_date: account.llm_mentions_subscription_expiry_date ?? null,
  };
}

export function registerSystemHealthTools(server: McpServer) {
  server.tool("mcp_system_health", "Read one compact operational report: site access, DataForSEO balance, configured integrations, and recent run status. Configured credentials are not proof a provider works; no secrets are returned.", {}, async () => {
    const sites = await loadConfiguredSiteContexts();
    const [gsc, account, runs, snapshot, configured] = await Promise.allSettled([
      gscGet("/sites"),
      get("/appendix/user_data"),
      listAgentRuns(1),
      (async () => {
        const sql = getPersistenceSql();
        if (!sql) return null;
        const rows = await sql`select started_at::text, ended_at::text, status, run_kind, jsonb_array_length(coalesce(errors, '[]'::jsonb))::int as error_count from seo_snapshot_runs order by started_at desc limit 1` as Array<Record<string, unknown>>;
        return rows[0] ?? null;
      })(),
      Promise.all(["DEEPSEEK_API_KEY", "ANTHROPIC_API_KEY", "SERPAPI_API_KEY", "SGAI_API_KEY", "PAGESPEED_API_KEY"].map(async (name) => [name, Boolean(await getRuntimeVariable(name))])),
    ]);
    const accessible = gsc.status === "fulfilled"
      ? new Map(((gsc.value as { siteEntry?: Array<{ siteUrl: string; permissionLevel: string }> }).siteEntry ?? []).map((entry) => [entry.siteUrl, entry.permissionLevel]))
      : null;
    const lastRun = runs.status === "fulfilled" ? ((runs.value as Array<Record<string, unknown>>)[0] as { started_at?: string; status?: string; stats?: { analysis_status?: string }; errors?: Array<{ stage?: string; error?: string }> } | undefined) : undefined;
    let dataforseo: Record<string, unknown>;
    try {
      if (account.status === "rejected") throw account.reason;
      dataforseo = { status: "ok", ...dataForSeoAccountSummary(account.value) };
    } catch (error) {
      dataforseo = { status: "failed", reason: error instanceof Error ? error.message.slice(0, 140) : "unknown" };
    }
    const report = {
      checked_at: new Date().toISOString(),
      sites: sites.map((site) => ({ country: site.countryCode, domain: site.domain, gsc: !site.gscProperty ? "not_configured" : !accessible ? "check_failed" : accessible.get(site.gscProperty) && accessible.get(site.gscProperty) !== "siteUnverifiedUser" ? "verified" : "not_verified", ga4: site.ga4PropertyId ? "configured_not_tested" : "not_configured" })),
      dataforseo,
      other_provider_credentials: configured.status === "fulfilled" ? Object.fromEntries(configured.value) : { status: "check_failed" },
      latest_agent_run: lastRun ? { started_at: lastRun.started_at, status: lastRun.status, analysis_status: lastRun.stats?.analysis_status ?? (lastRun.errors?.some((e) => /deepseek|opus/.test(e.stage ?? "")) ? "provider_error_reported" : "unknown") } : null,
      latest_snapshot_run: snapshot.status === "fulfilled" ? snapshot.value : { status: "check_failed" },
      checks_failed: [gsc, account, runs, snapshot, configured].filter((result) => result.status === "rejected").length,
    };
    return { content: [{ type: "text" as const, text: JSON.stringify(report) }] };
  });
}
