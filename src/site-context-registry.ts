import { getRuntimeVariable } from "./runtime-config.js";

export type SiteContextVariable = {
  code: string;
  domainVar: string;
  siteVar: string;
  ga4Var: string;
  countryCode: string;
  locationVar: string;
  defaultLocationCode: number;
  ga4FallbackVar?: string;
};

// The dashboard and scheduled snapshots must use the same registry. A site is
// collected only after its domain and GSC property are configured at runtime.
export const SITE_CONTEXT_VARIABLES: SiteContextVariable[] = [
  { code: "co", domainVar: "DNA_DOMAIN_CO", siteVar: "DNA_SITE_CO", ga4Var: "GA4_PROPERTY_ID_CO", ga4FallbackVar: "GA4_PROPERTY_ID", countryCode: "co", locationVar: "DNA_LOCATION_CO", defaultLocationCode: 2170 },
  { code: "mx", domainVar: "DNA_DOMAIN_MX", siteVar: "DNA_SITE_MX", ga4Var: "GA4_PROPERTY_ID_MX", countryCode: "mx", locationVar: "DNA_LOCATION_MX", defaultLocationCode: 2484 },
  { code: "lta", domainVar: "DNA_DOMAIN_LTA", siteVar: "DNA_SITE_LTA", ga4Var: "GA4_PROPERTY_ID_LTA", countryCode: "co", locationVar: "DNA_LOCATION_LTA", defaultLocationCode: 2170 },
  { code: "mx_edu", domainVar: "DNA_DOMAIN_MX_EDU", siteVar: "DNA_SITE_MX_EDU", ga4Var: "GA4_PROPERTY_ID_MX_EDU", countryCode: "mx", locationVar: "DNA_LOCATION_MX_EDU", defaultLocationCode: 2484 },
  { code: "ar", domainVar: "DNA_DOMAIN_AR", siteVar: "DNA_SITE_AR", ga4Var: "GA4_PROPERTY_ID_AR", countryCode: "ar", locationVar: "DNA_LOCATION_AR", defaultLocationCode: 2032 },
  { code: "ar_new", domainVar: "DNA_DOMAIN_AR_NEW", siteVar: "DNA_SITE_AR_NEW", ga4Var: "GA4_PROPERTY_ID_AR_NEW", countryCode: "ar", locationVar: "DNA_LOCATION_AR_NEW", defaultLocationCode: 2032 },
  { code: "pe", domainVar: "DNA_DOMAIN_PE", siteVar: "DNA_SITE_PE", ga4Var: "GA4_PROPERTY_ID_PE", countryCode: "pe", locationVar: "DNA_LOCATION_PE", defaultLocationCode: 2604 },
  { code: "cl", domainVar: "DNA_DOMAIN_CL", siteVar: "DNA_SITE_CL", ga4Var: "GA4_PROPERTY_ID_CL", countryCode: "cl", locationVar: "DNA_LOCATION_CL", defaultLocationCode: 2152 },
  { code: "us", domainVar: "DNA_DOMAIN_US", siteVar: "DNA_SITE_US", ga4Var: "GA4_PROPERTY_ID_US", countryCode: "us", locationVar: "DNA_LOCATION_US", defaultLocationCode: 2840 },
];

export type ConfiguredSiteContext = { domain: string; gscProperty: string | null; ga4PropertyId: string | null; countryCode: string; locationCode: number };

export function parseExtraSiteContexts(raw: string | null): ConfiguredSiteContext[] {
  if (!raw) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value) || value.length > 30) throw new Error("SEO_EXTRA_SITES_JSON must be an array of at most 30 sites");
  return value.map((item) => {
    if (!item || typeof item !== "object") throw new Error("Invalid extra site");
    const site = item as Record<string, unknown>;
    const domain = String(site.domain ?? "").toLowerCase();
    const countryCode = String(site.countryCode ?? "").toLowerCase();
    const locationCode = Number(site.locationCode);
    const gscProperty = site.gscProperty == null ? null : String(site.gscProperty);
    const ga4PropertyId = site.ga4PropertyId == null ? null : String(site.ga4PropertyId);
    if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(domain) || !/^[a-z]{2}$/.test(countryCode) || !Number.isSafeInteger(locationCode) || locationCode <= 0 ||
      (gscProperty && !(gscProperty === `sc-domain:${domain}` || new URL(gscProperty).hostname === domain)) ||
      (ga4PropertyId && !/^(?:properties\/)?[0-9]+$/.test(ga4PropertyId))) throw new Error(`Invalid extra site configuration: ${domain}`);
    return { domain, countryCode, locationCode, gscProperty, ga4PropertyId };
  });
}

export async function loadConfiguredSiteContexts(): Promise<ConfiguredSiteContext[]> {
  const sites: ConfiguredSiteContext[] = [];
  for (const site of SITE_CONTEXT_VARIABLES) {
    const domain = await getRuntimeVariable(site.domainVar);
    if (!domain) continue;
    sites.push({
      domain,
      gscProperty: await getRuntimeVariable(site.siteVar) ?? null,
      ga4PropertyId: await getRuntimeVariable(site.ga4Var) ?? (site.ga4FallbackVar ? await getRuntimeVariable(site.ga4FallbackVar) : null) ?? null,
      countryCode: site.countryCode,
      locationCode: Number(await getRuntimeVariable(site.locationVar) ?? site.defaultLocationCode),
    });
  }
  for (const site of parseExtraSiteContexts(await getRuntimeVariable("SEO_EXTRA_SITES_JSON") ?? null)) {
    if (sites.some((existing) => existing.domain === site.domain)) throw new Error(`Duplicate configured site: ${site.domain}`);
    sites.push(site);
  }
  return sites;
}
