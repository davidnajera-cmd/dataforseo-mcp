import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { get } from "./dataforseo-client.js";
import { gscGet } from "./gsc-client.js";
import { getPersistenceSql } from "./persistence-store.js";
import { listAgentRuns } from "./backlog-store.js";
import { getRuntimeVariable } from "./runtime-config.js";
import { loadConfiguredSiteContexts } from "./site-context-registry.js";
import { getCredits } from "./scrapegraph-client.js";

export function dataForSeoAccountSummary(raw: unknown) {
  const task = (raw as { tasks?: Array<{ status_code?: number; result?: Array<{ money?: { balance?: number; statistics?: { day?: { total?: number } } }; backlinks_subscription_expiry_date?: string; llm_mentions_subscription_expiry_date?: string }> }> })?.tasks?.[0];
  if (task?.status_code !== 20000 || !task.result?.[0]) throw new Error(`DataForSEO account status ${task?.status_code ?? "unknown"}`);
  const account = task.result[0];
  return {
    balance_usd: account.money?.balance ?? null,
    spent_today_usd: account.money?.statistics?.day?.total ?? null,
    balance_warning: typeof account.money?.balance === "number" && account.money.balance < 25,
    backlinks_subscription_expiry_date: account.backlinks_subscription_expiry_date ?? null,
    llm_mentions_subscription_expiry_date: account.llm_mentions_subscription_expiry_date ?? null,
  };
}

export function serpApiAccountSummary(raw: unknown) {
  const account = raw as { this_month_usage?: number; total_searches_left?: number; plan_renewal_date?: string; error?: string };
  if (account?.error || typeof account?.total_searches_left !== "number") throw new Error(account?.error ?? "SerpApi account response missing balance");
  return { used_this_month: account.this_month_usage ?? null, remaining_searches: account.total_searches_left,
    renewal_date: account.plan_renewal_date ?? null, balance_warning: account.total_searches_left < 20 };
}

export function scrapeGraphCreditsSummary(raw: unknown) {
  const credits = raw as { remaining?: number; used?: number };
  if (typeof credits?.remaining !== "number") throw new Error("ScrapeGraph credits response missing balance");
  return { used_credits: credits.used ?? null, remaining_credits: credits.remaining, balance_warning: credits.remaining < 100 };
}

export function registerSystemHealthTools(server: McpServer) {
  server.tool("mcp_system_health", "Read one compact operational report: site access, DataForSEO balance, configured integrations, and recent run status. Configured credentials are not proof a provider works; no secrets are returned.", {}, async () => {
    const sites = await loadConfiguredSiteContexts();
    const [gsc, account, scrapegraph, serpapi, runs, snapshot, configured] = await Promise.allSettled([
      gscGet("/sites"),
      get("/appendix/user_data"),
      (async () => (await getRuntimeVariable("SGAI_API_KEY")) ? (await getCredits()).data : null)(),
      (async () => {
        const key = await getRuntimeVariable("SERPAPI_API_KEY");
        if (!key) return null;
        const url = new URL("https://serpapi.com/account.json");
        url.searchParams.set("api_key", key);
        const response = await fetch(url);
        if (!response.ok) throw new Error(`SerpApi account HTTP ${response.status}`);
        return response.json();
      })(),
      listAgentRuns(1),
      (async () => {
        const sql = getPersistenceSql();
        if (!sql) return null;
        const rows = await sql`select started_at::text, ended_at::text, status, run_kind,
          jsonb_array_length(coalesce(errors, '[]'::jsonb))::int as error_count,
          (select stats->'traffic'->'source_status_by_site' from seo_snapshot_runs
            where stats ? 'traffic' order by started_at desc limit 1) as source_status_by_site
          from seo_snapshot_runs order by started_at desc limit 1` as Array<Record<string, unknown>>;
        return rows[0] ?? null;
      })(),
      Promise.all(["DEEPSEEK_API_KEY", "ANTHROPIC_API_KEY", "SERPAPI_API_KEY", "SGAI_API_KEY", "PAGESPEED_API_KEY"].map(async (name) => [name, Boolean(await getRuntimeVariable(name))])),
    ]);
    const accessible = gsc.status === "fulfilled"
      ? new Map(((gsc.value as { siteEntry?: Array<{ siteUrl: string; permissionLevel: string }> }).siteEntry ?? []).map((entry) => [entry.siteUrl, entry.permissionLevel]))
      : null;
    const lastRun = runs.status === "fulfilled" ? ((runs.value as Array<Record<string, unknown>>)[0] as { started_at?: string; status?: string; stats?: { analysis_status?: string }; errors?: Array<{ stage?: string; error?: string }> } | undefined) : undefined;
    const captureStatus = snapshot.status === "fulfilled" ? (snapshot.value as { source_status_by_site?: Record<string, { gsc: string; ga4: string }> } | null)?.source_status_by_site : undefined;
    let dataforseo: Record<string, unknown>;
    try {
      if (account.status === "rejected") throw account.reason;
      dataforseo = { status: "ok", ...dataForSeoAccountSummary(account.value) };
    } catch (error) {
      dataforseo = { status: "failed", reason: error instanceof Error ? error.message.slice(0, 140) : "unknown" };
    }
    const report = {
      checked_at: new Date().toISOString(),
      sites: sites.map((site) => ({ country: site.countryCode, domain: site.domain,
        gsc: !site.gscProperty ? "not_configured" : !accessible ? "check_failed" : accessible.get(site.gscProperty) && accessible.get(site.gscProperty) !== "siteUnverifiedUser" ? "verified" : "not_verified",
        ga4: site.ga4PropertyId ? "configured_not_tested" : "not_configured",
        last_capture: captureStatus?.[site.domain] ?? null })),
      dataforseo,
      scrapegraph: scrapegraph.status === "rejected" ? { status: "failed", reason: String(scrapegraph.reason).slice(0, 140) } : scrapegraph.value === null ? { status: "not_configured" } : (() => {
        try { return { status: "ok", ...scrapeGraphCreditsSummary(scrapegraph.value) }; }
        catch (error) { return { status: "failed", reason: String(error).slice(0, 140) }; }
      })(),
      serpapi: serpapi.status === "rejected" ? { status: "failed", reason: String(serpapi.reason).slice(0, 140) } : serpapi.value === null ? { status: "not_configured" } : (() => {
        try { return { status: "ok", ...serpApiAccountSummary(serpapi.value) }; }
        catch (error) { return { status: "failed", reason: String(error).slice(0, 140) }; }
      })(),
      other_provider_credentials: configured.status === "fulfilled" ? Object.fromEntries(configured.value) : { status: "check_failed" },
      latest_agent_run: lastRun ? { started_at: lastRun.started_at, status: lastRun.status, analysis_status: lastRun.stats?.analysis_status ?? (lastRun.errors?.some((e) => /deepseek|opus/.test(e.stage ?? "")) ? "provider_error_reported" : "unknown") } : null,
      latest_snapshot_run: snapshot.status === "fulfilled" ? snapshot.value : { status: "check_failed" },
      checks_failed: [gsc, account, scrapegraph, serpapi, runs, snapshot, configured].filter((result) => result.status === "rejected").length,
    };
    return { content: [{ type: "text" as const, text: JSON.stringify(report) }] };
  });
}
