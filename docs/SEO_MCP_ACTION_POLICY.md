# Acciones que cambian estado

Inventario revisado de las 370 herramientas el 27 de diciembre de 2026. Estas 58 herramientas crean, publican, responden, modifican o eliminan estado. Todas requieren alcance, aprobación individual del servidor y protección contra repetición.

Las 148 consultas o trabajos que consumen créditos están enumerados por nombre en `src/mcp-tool-inventory.ts` (`PAID_TOOL_NAMES`) y también requieren aprobación. No existe tope de presupuesto.

## Autorización

El administrador emite una aprobación para una clave MCP, una herramienta y sus argumentos exactos mediante `POST /api/mcp-approvals` con `x-admin-token`. El cuerpo contiene `actor_key_id`, `tool`, `arguments`, `reason` y `expires_minutes` (1–60). El servidor guarda solo la huella de los argumentos y consume la aprobación una vez. Una herramienta nueva debe añadirse al inventario revisado antes de poder recibir una aprobación.

Para responder una reseña de Google desde Claude, el agente llama `zernio_googlebusiness_review_reply_upsert` con el texto definitivo. Si falta permiso, el MCP guarda una solicitud pendiente y devuelve su identificador sin publicar. David revisa y aprueba o rechaza el texto exacto en Growth Control → Variables → Aprobaciones MCP, usando el token administrador. Al aprobar, el agente repite la llamada con los mismos argumentos: la aprobación concede **solo esa respuesta**, incluso si el conector tiene alcance de lectura, y se consume una vez. Las solicitudes vencen en 60 minutos. El resto de acciones conserva sus permisos y aprobaciones habituales.

## Listado de acciones

- `agent_run_now`
- `backlog_add_note`
- `backlog_assign`
- `backlog_create`
- `backlog_slack_sync_now`
- `backlog_update_status`
- `bing_submit_url`
- `bing_submit_url_batch`
- `business_google_reviews_task_post`
- `gbp_backfill_now`
- `gsc_bulk_request_indexing`
- `gsc_sitemaps_delete`
- `gsc_sitemaps_submit`
- `gsc_sites_add`
- `gsc_sites_delete`
- `gsc_submit_sitemap_and_verify`
- `gsc_url_cancel_indexing`
- `gsc_url_request_indexing`
- `keyword_universe_add`
- `keyword_universe_remove`
- `keyword_universe_set_active`
- `keyword_universe_set_core`
- `merchant_amazon_asin_task_post`
- `merchant_amazon_products_task_post`
- `onpage_full_crawl_sync`
- `onpage_task_post`
- `scrapegraph_crawl_resume`
- `scrapegraph_crawl_start`
- `scrapegraph_crawl_stop`
- `serp_google_organic_task_post`
- `site_verification_verify`
- `snapshot_run_now`
- `zernio_ads_boost_post`
- `zernio_connect_get_url`
- `zernio_googlebusiness_attributes_update`
- `zernio_googlebusiness_food_menus_update`
- `zernio_googlebusiness_location_select`
- `zernio_googlebusiness_location_update`
- `zernio_googlebusiness_media_delete`
- `zernio_googlebusiness_media_upload`
- `zernio_googlebusiness_place_action_create`
- `zernio_googlebusiness_place_action_delete`
- `zernio_googlebusiness_place_action_update`
- `zernio_googlebusiness_post_create`
- `zernio_googlebusiness_review_reply_delete`
- `zernio_googlebusiness_review_reply_upsert`
- `zernio_googlebusiness_services_replace`
- `zernio_instagram_post_carousel`
- `zernio_instagram_post_feed`
- `zernio_instagram_post_reel`
- `zernio_instagram_post_story`
- `zernio_linkedin_post_document`
- `zernio_linkedin_post_text`
- `zernio_posts_create`
- `zernio_profiles_create`
- `zernio_tiktok_post_photo_carousel`
- `zernio_tiktok_post_video`
- `zernio_youtube_post_video`
