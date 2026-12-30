// Tool bundle definitions for the MCP. Each bundle exposes a curated subset
// of the tools so clients with practical tool-count limits can connect to a
// focused workflow without overwhelming the model.
//
// Architectural note:
// - Some bundles include provider-shaped SEO data ("vendor base"), especially
//   SERP/Labs/Backlinks/OnPage families.
// - The differentiator of this repository is the business layer around those
//   sources: GSC, history, dashboards, backlog, social, brand, and workflow
//   logic specific to DNA Music.
//
// A tool can be in multiple bundles. The matcher uses regex prefix or exact
// name match. The 'full' bundle is the escape hatch — exposes everything.

export type BundleName = "research" | "seo" | "claude" | "pauta" | "agent" | "chatgpt" | "full";

export const BUNDLE_POSITIONING: Record<BundleName, { primaryLayer: "vendor-base" | "business-layer" | "mixed"; note: string }> = {
  research: {
    primaryLayer: "mixed",
    note: "Research, voice-of-customer, AI visibility, ads, and social signals. Good bridge between commodity data and business insight.",
  },
  seo: {
    primaryLayer: "mixed",
    note: "Compact technical SEO workflow for Claude: audit, search performance, crawlability and speed. Use full for specialist-only tools.",
  },
  claude: {
    primaryLayer: "mixed",
    note: "OAuth-protected compact SEO workflow for Claude web connectors.",
  },
  pauta: {
    primaryLayer: "business-layer",
    note: "Competitive ads and audience-intelligence bundle for decision-making workflows.",
  },
  agent: {
    primaryLayer: "business-layer",
    note: "Automation bundle centered on backlog, history, brand knowledge, snapshots, and social inputs.",
  },
  chatgpt: {
    primaryLayer: "business-layer",
    note: "Compact, read-only-first discovery bundle for ChatGPT clients with constrained tool catalogs.",
  },
  full: {
    primaryLayer: "mixed",
    note: "Everything. Internal power bundle, not the default recommendation for constrained clients.",
  },
};

const BUNDLE_PATTERNS: Record<Exclude<BundleName, "full">, Array<RegExp | string>> = {
  // Market research + customer voice + AI visibility — the strategist toolkit
  research: [
    // GSC core
    /^gsc_search_analytics_query$/,
    /^gsc_keyword_opportunities$/,
    /^gsc_search_analytics_compare$/,
    /^gsc_site_health_report$/,
    /^gsc_url_inspection$/,
    /^gsc_sites_list$/,
    // Keyword + intent
    /^labs_google_top_searches$/,
    /^labs_google_keyword_ideas$/,
    /^labs_google_keyword_overview$/,
    /^labs_google_search_intent$/,
    /^labs_google_keyword_suggestions$/,
    /^keywords_google_trends_live$/,
    /^keywords_google_search_volume_live$/,
    // SERP + AI
    /^serp_google_organic_live$/,
    /^serp_google_news_live$/,
    /^serp_google_ai_mode_live$/,
    /^serpapi_google_news$/,
    /^serpapi_google_trends$/,
    /^ai_optimization_chatgpt_live$/,
    /^ai_optimization_perplexity_live$/,
    /^ai_optimization_claude_live$/,
    /^ai_optimization_gemini_live$/,
    /^ai_optimization_llm_mentions_search$/,
    /^ai_optimization_llm_mentions_top_domains$/,
    // Social + customer voice
    /^social_tiktok_content$/,
    /^social_tiktok_comments$/,
    /^social_instagram_scraper$/,
    /^social_youtube_transcript$/,
    /^video_evidence_/,
    /^video_geo_brief$/,
    /^scrapegraph_/,
    /^social_intel_/,
    /^zernio_/,
    /^gbp_history_/,
    /^gbp_backfill_/,
    /^market_news_monitor$/,
    /^market_reddit_intelligence$/,
    // Local + content crawl
    /^local_google_maps_scraper$/,
    /^web_content_crawler$/,
    /^apify_google_search_multi_engine$/,
    /^apify_link_prospecting_/,
    /^apify_meta_brand_collaboration$/,
    /^apify_tripadvisor_lead_enrichment$/,
    /^apify_mcp_connector_/,
    // Ad library (creative intel useful for research)
    /^adlib_meta_search$/,
    /^adlib_google_search$/,
    /^adlib_tiktok_search$/,
    /^serp_google_ads_advertisers_live$/,
    // Brand + history + playbook
    /^brand_/,
    /^history_/,
    /^seo_workflow_playbook$/,
    /^video_evidence_/,
    /^video_geo_brief$/,
  ],

  // Compact technical SEO workflow. Claude loads tool schemas into context, so
  // its default connector must remain small enough to execute a request.
  seo: [
    /^mcp_system_health$/,
    /^seo_market_brief$/,
    /^backlog_(list|get|create|cleanup_preview)$/,
    /^seo_audit_start$/,
    /^seo_audit_scorecard$/,
    /^seo_consultant_review$/,
    /^gsc_site_health_report$/,
    /^gsc_search_analytics_query$/,
    /^gsc_keyword_opportunities$/,
    /^gsc_sitemaps_list$/,
    /^gsc_url_inspection$/,
    /^backlinks_summary$/,
    /^schema_validate_url$/,
    /^http_headers_inspect$/,
    /^http_robots_txt$/,
    /^pagespeed_analyze_url$/,
    /^history_domain_rankings$/,
    /^seo_workflow_playbook$/,
  ],

  claude: [
    /^mcp_system_health$/,
    /^seo_market_brief$/,
    /^zernio_googlebusiness_review_reply_upsert$/,
    /^backlog_(list|get|create|cleanup_preview)$/,
    /^seo_audit_start$/,
    /^seo_audit_scorecard$/,
    /^seo_consultant_review$/,
    /^gsc_site_health_report$/,
    /^gsc_search_analytics_query$/,
    /^gsc_keyword_opportunities$/,
    /^gsc_sitemaps_list$/,
    /^gsc_url_inspection$/,
    /^backlinks_summary$/,
    /^schema_validate_url$/,
    /^http_headers_inspect$/,
    /^http_robots_txt$/,
    /^pagespeed_analyze_url$/,
    /^history_domain_rankings$/,
    /^seo_workflow_playbook$/,
  ],

  // Competitive ads intelligence — for Maestro Pauta + research overlap
  pauta: [
    /^adlib_/,
    /^apify_run_actor$/,
    /^serp_google_ads_advertisers_live$/,
    /^serpapi_google_ads_transparency$/,
    /^social_tiktok_/,
    /^social_instagram_scraper$/,
    /^social_youtube_transcript$/,
    /^scrapegraph_/,
    /^social_intel_/,
    /^zernio_/,
    /^gbp_history_/,
    /^ai_optimization_/,
    /^market_news_monitor$/,
    /^local_google_maps_scraper$/,
    /^labs_google_competitors_domain$/,
    /^labs_google_serp_competitors$/,
    /^seo_workflow_playbook$/,
    /^apify_google_search_multi_engine$/,
    /^apify_link_prospecting_/,
    /^apify_meta_brand_collaboration$/,
    /^apify_mcp_connector_/,
  ],

  // Agent operation: backlog, research briefs, agent runs, schemas, playbooks
  agent: [
    /^mcp_system_health$/,
    /^seo_market_brief$/,
    /^seo_audit_scorecard$/,
    /^seo_consultant_review$/,
    /^backlog_/,
    /^agent_runs_/,
    /^brand_/,
    /^history_/,
    /^seo_workflow_playbook$/,
    /^seo_legacy_redirect_audit$/,
    /^snapshot_/,
    /^keyword_universe_/,
    /^social_intel_/,
    /^scrapegraph_/,
    /^zernio_/,
    /^gbp_history_/,
    /^gbp_backfill_/,
    /^apify_mcp_connector_/,
    /^video_evidence_/,
    /^video_geo_brief$/,
  ],

  chatgpt: [
    /^http_headers_inspect$/,
    /^http_robots_txt$/,
    /^gsc_site_health_report$/,
    /^gsc_search_analytics_query$/,
    /^gsc_keyword_opportunities$/,
    /^gsc_search_analytics_compare$/,
    /^gsc_sitemaps_list$/,
    /^gsc_url_inspection$/,
    /^pagespeed_analyze_url$/,
    /^schema_validate_url$/,
    /^schema_extract_url$/,
    /^backlinks_summary$/,
    /^backlinks_anchors$/,
    /^history_domain_rankings$/,
    /^history_traffic$/,
    /^brand_dna_offer_summary$/,
    /^brand_map_keyword_to_program$/,
    /^seo_workflow_playbook$/,
  ],
};

export function isToolInBundle(toolName: string, bundle: BundleName): boolean {
  if (bundle === "full") return true;
  if (toolName.startsWith("mcp_capabilities_") || toolName === "mcp_tool_preflight" || toolName === "mcp_execution_status") return true;
  const patterns = BUNDLE_PATTERNS[bundle];
  if (!patterns) return false;
  for (const p of patterns) {
    if (typeof p === "string") {
      if (p === toolName) return true;
    } else {
      if (p.test(toolName)) return true;
    }
  }
  return false;
}

export function listBundles(): BundleName[] {
  return ["research", "seo", "claude", "pauta", "agent", "chatgpt", "full"];
}

export function isValidBundle(s: string | undefined): s is BundleName {
  return s !== undefined && (["research", "seo", "claude", "pauta", "agent", "chatgpt", "full"] as const).includes(s as BundleName);
}
