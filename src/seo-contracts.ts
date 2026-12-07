/** Request-body builders for provider APIs with stricter schemas than MCP. */
export function buildLlmMentionsTopDomainsBody(input: { keywords: string[]; location_code?: number; language_code?: string; platform?: "chat_gpt" | "google"; limit?: number }) {
  return { target: input.keywords.map((keyword) => ({ keyword })), location_code: input.location_code ?? 2170, language_code: input.language_code ?? "es", platform: input.platform ?? "google", limit: input.limit ?? 50 };
}

export function buildKeywordIdeasBody(input: { keyword: string; location_code?: number; language_code?: string; limit?: number }) {
  return { keywords: [input.keyword], location_code: input.location_code ?? 2170, language_code: input.language_code ?? "es", limit: input.limit ?? 50 };
}

export function buildDomainIntersectionBody(input: { domain: string; competitors: string[]; location_code?: number; language_code?: string; limit?: number }) {
  if (input.competitors.length !== 1) throw new Error("competitor_domain_gap supports exactly one competitor because DataForSEO domain_intersection accepts target1 and target2 only");
  return { target1: input.domain, target2: input.competitors[0], location_code: input.location_code ?? 2170, language_code: input.language_code ?? "es", limit: input.limit ?? 100 };
}

export function buildBusinessListingsBody(input: { keyword?: string; categories?: string[]; location_coordinate?: string; location_code?: number; limit?: number }) {
  if (input.location_code !== undefined && !input.location_coordinate) throw new Error("business_listings_search requires location_coordinate (latitude,longitude,radius-km); the upstream Business Listings API does not accept location_code");
  return { ...(input.keyword ? { title: input.keyword, description: input.keyword } : {}), ...(input.categories ? { categories: input.categories } : {}), ...(input.location_coordinate ? { location_coordinate: input.location_coordinate } : {}), limit: input.limit ?? 20 };
}
