import { unzipSync } from "fflate";
import { reconcileAramcoObjects } from './aramco-phase3.js';
const ROUTES = { "/snapshots/current/dashboard.json": { name: "dashboard", github: "/data/dashboard-summary-snapshot.json" }, "/snapshots/current/objects.json": { name: "objects", github: "/data/master-database-snapshot.json" }, "/research/liberica-morphology-2026.json": { key: "research/liberica-morphology-2026.json", github: "/data/liberica-morphology-2026.json" }, "/references/kph_2019_riau.geojson": { key: "references/kph_2019_riau.geojson" }, "/manifests/current.json": { key: "manifests/current.json" } }, PUBLIC_HEADERS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, HEAD, OPTIONS", "access-control-max-age": "86400", "x-content-type-options": "nosniff" }, STAFF_API_HEADERS = { "access-control-allow-origin": "https://webgisyg.id", "access-control-allow-methods": "GET, HEAD, OPTIONS", "access-control-allow-headers": "authorization", "access-control-max-age": "3600", vary: "Origin", "x-content-type-options": "nosniff" }, META = { httpMetadata: { contentType: "application/json; charset=utf-8", cacheControl: "public, max-age=300" } };
ROUTES["/references/rspo-riau-groups.geojson"] = { key: "references/rspo-riau-groups.geojson" };
ROUTES["/dayun/program.json"] = { key: "dayun/program.json", github: "/data/dayun-program.json", cache: "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" };
ROUTES["/dayun/map.geojson"] = { key: "dayun/map.geojson", github: "/data/dayun-map.geojson", cache: "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" };
ROUTES["/dayun/context.geojson"] = { key: "dayun/context.geojson", github: "/data/dayun-context.geojson", cache: "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" };
ROUTES["/dayun/gawangan-details.json"] = { key: "dayun/gawangan-details.json", github: "/data/dayun-gawangan-details.json", cache: "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" };
ROUTES["/dayun/blocks.geojson"] = { key: "dayun/blocks.geojson", github: "/data/dayun-blocks.geojson", cache: "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" };
// Faperta UR operational data is served only by authenticated staff routes below.
function json(value, status = 200, headers = {}) {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json; charset=utf-8", ...PUBLIC_HEADERS, ...headers } });
}
function staffJson(value, status = 200, headers = {}) {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json; charset=utf-8", ...STAFF_API_HEADERS, "cache-control": "no-store", ...headers } });
}
function publicResponse(response, source, cache) {
  const h = new Headers(response.headers);
  return Object.entries(PUBLIC_HEADERS).forEach(([k, v]) => h.set(k, v)), h.set("cache-control", cache), h.set("x-yg-data-source", source), new Response(response.body, { status: response.status, headers: h });
}
async function hash(text) {
  const data = new TextEncoder().encode(text), digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
async function authorized(request, secret) {
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!secret || !supplied) return false;
  const [a, b] = await Promise.all([hash(supplied), hash(secret)]);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return 0 === difference;
}
async function r2Key(env, route) {
  if (route.key) return route.key;
  const object = await env.PUBLIC_SNAPSHOTS.get("manifests/current.json");
  if (!object) return `snapshots/current/${route.name}.json`;
  try {
    const manifest = JSON.parse(await object.text());
    return String(manifest?.snapshots?.[route.name]?.path || "").replace(/^\//, "") || `snapshots/current/${route.name}.json`;
  } catch {
    return `snapshots/current/${route.name}.json`;
  }
}
async function fromR2(request, env, route) {
  if (!env.PUBLIC_SNAPSHOTS) return null;
  const object = await env.PUBLIC_SNAPSHOTS.get(await r2Key(env, route));
  if (!object) return null;
  const h = new Headers();
  return object.writeHttpMetadata(h), h.set("etag", object.httpEtag), h.has("content-type") || h.set("content-type", "application/json; charset=utf-8"), publicResponse(new Response("HEAD" === request.method ? null : object.body, { headers: h }), "r2", route.cache || "public, max-age=300, stale-while-revalidate=3600");
}
async function fallback(request, env, route) {
  if (!route.github) return null;
  try {
    const response = await fetch(env.GITHUB_ORIGIN + route.github, { headers: { accept: "application/json" } });
    if (response.ok) return publicResponse(new Response("HEAD" === request.method ? null : response.body, { status: response.status, headers: response.headers }), "github-pages", "public, max-age=60, stale-while-revalidate=300");
  } catch (error) {
    console.warn({ event: "github_fallback_failed", message: error.message });
  }
  return null;
}
async function fetchJson(url) {
  const response = await fetch(url, { headers: { accept: "application/json", "user-agent": "YG-GeoPortal-Cloudflare-Snapshot/1.0" }, redirect: "follow" });
  if (!response.ok) throw new Error(`upstream_http_${response.status}`);
  const value = await response.json();
  if (!value || "object" != typeof value) throw new Error("invalid_upstream_json");
  return value;
}
function normalizeJson(value) {
  let current = value;
  for (let depth = 0; depth < 2 && "string" == typeof current; depth++) try {
    current = JSON.parse(current);
  } catch {
    return null;
  }
  return current && "object" == typeof current ? current : null;
}
function safeSession(session) {
  if (!session || "object" != typeof session) return {};
  const { createdByEmail, ...rest } = session;
  return rest;
}
function safeQuestion(question) {
  if (!question || "object" != typeof question) return {};
  const { createdByEmail, ...rest } = question;
  return rest;
}
async function prepostStaffApi(request, env, url) {
  const isDetail = "/api/prepost/session-detail" === url.pathname, sessionId = String(url.searchParams.get("sessionId") || "").trim();
  if (isDetail && !/^[a-zA-Z0-9_-]{1,100}$/.test(sessionId)) return staffJson({ ok: false, error: "invalid_session_id" }, 400);
  const upstream = new URL(env.APPS_SCRIPT_BASE);
  upstream.searchParams.set("page", isDetail ? "prepost-session-detail" : "prepost-live-summary"), isDetail ? upstream.searchParams.set("sessionId", sessionId) : upstream.searchParams.set("scope", "active");
  try {
    const response = await fetch(upstream.toString(), { headers: { accept: "application/json", "user-agent": "YG-GeoPortal-Cloudflare-Staff-API/1.0" }, redirect: "follow" });
    if (!response.ok) throw new Error(`upstream_http_${response.status}`);
    const data = normalizeJson(await response.json());
    if (!data) throw new Error("invalid_upstream_json");
    return staffJson(isDetail ? { ...data, session: safeSession(data.session), questions: Array.isArray(data.questions) ? data.questions.map(safeQuestion) : [] } : { ...data, sessions: Array.isArray(data.sessions) ? data.sessions.map((item) => safeSession(item?.session || item)) : [] }, 200, { "x-yg-data-source": "apps-script" });
  } catch (error) {
    return console.error({ event: "prepost_staff_api_failed", path: url.pathname, message: error.message }), staffJson({ ok: false, error: "upstream_unavailable" }, 502, { "retry-after": "30" });
  }
}
async function staffAuthResultApi(env, url) {
  const requestId = String(url.searchParams.get("requestId") || "").trim();
  if (!/^yg-auth-[a-zA-Z0-9_-]{1,100}$/.test(requestId)) return staffJson({ ok: false, error: "invalid_request_id" }, 400);
  const upstream = new URL(env.APPS_SCRIPT_BASE);
  upstream.searchParams.set("page", "editor-auth-result"), upstream.searchParams.set("requestId", requestId);
  try {
    const response = await fetch(upstream.toString(), { headers: { accept: "application/json", "user-agent": "YG-GeoPortal-Cloudflare-Staff-Auth/1.0" }, redirect: "follow" });
    if (!response.ok) throw new Error(`upstream_http_${response.status}`);
    const data = normalizeJson(await response.json());
    if (!data) throw new Error("invalid_upstream_json");
    return staffJson(data, 200, { "x-yg-data-source": "apps-script" });
  } catch (error) {
    return console.error({ event: "staff_auth_result_failed", message: error.message }), staffJson({ ok: false, error: "upstream_unavailable" }, 502, { "retry-after": "2" });
  }
}
async function psInboxRead(request, env) {
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token || !(await validStaffToken(token, env))) return staffJson({ok:false},401);
  const upstream = new URL(env.APPS_SCRIPT_BASE);
  upstream.searchParams.set("page","ps-inbox");
  upstream.searchParams.set("sessionToken",token);
  try {
    const response = await fetch(upstream,{headers:{accept:"application/json"},signal:AbortSignal.timeout(100000)});
    if (!response.ok) return staffJson({ok:false},502);
    const data = normalizeJson(await response.json());
    if (!data || data.ok === false || !Array.isArray(data.records)) return staffJson({ok:false},422);
    return staffJson({records:data.records,scannedAtLabel:data.scannedAtLabel || ""});
  } catch (e) {
    return staffJson({ok:false},e.name === "TimeoutError" ? 504 : 502);
  }
}
async function donorProgrammeApi(request, env) {
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "", upstream = new URL(env.APPS_SCRIPT_BASE);
  upstream.searchParams.set("page", "donor-programmes"), supplied && upstream.searchParams.set("sessionToken", supplied);
  const respond = (value, status = 200, headers = {}) => supplied ? staffJson(value, status, headers) : json(value, status, { "cache-control": "no-store", ...headers });
  try {
    const response = await fetch(upstream.toString(), { headers: { accept: "application/json", "user-agent": "YG-GeoPortal-Cloudflare-Donor-API/1.0" }, redirect: "follow" });
    if (!response.ok) throw new Error(`upstream_http_${response.status}`);
    const data = normalizeJson(await response.json());
    if (!data) throw new Error("invalid_upstream_json");
    return respond(data, 200, { "x-yg-data-source": "apps-script" });
  } catch (error) {
    return console.error({ event: "donor_programme_api_failed", message: error.message }), respond({ ok: false, error: "upstream_unavailable" }, 502, { "retry-after": "30" });
  }
}
async function donorAdminResultApi(request, env, url) {
  const requestId = String(url.searchParams.get("requestId") || "").trim(), supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  if (!/^yg-donor-[a-zA-Z0-9_-]{1,120}$/.test(requestId)) return staffJson({ ok: false, error: "invalid_request_id" }, 400);
  if (!supplied) return staffJson({ ok: false, error: "unauthorized" }, 401);
  const upstream = new URL(env.APPS_SCRIPT_BASE);
  upstream.searchParams.set("page", "donor-admin-result"), upstream.searchParams.set("requestId", requestId), upstream.searchParams.set("sessionToken", supplied);
  try {
    const response = await fetch(upstream.toString(), { headers: { accept: "application/json", "user-agent": "YG-GeoPortal-Cloudflare-Donor-Admin/1.0" }, redirect: "follow" });
    if (!response.ok) throw new Error(`upstream_http_${response.status}`);
    const data = normalizeJson(await response.json());
    if (!data) throw new Error("invalid_upstream_json");
    return staffJson(data);
  } catch (error) {
    return console.error({ event: "donor_admin_result_api_failed", message: error.message }), staffJson({ ok: false, error: "upstream_unavailable" }, 502, { "retry-after": "30" });
  }
}
const staffTokenCache = new Map();
const staffTokenChecks = new Map();
const STAFF_TOKEN_CACHE_MS = 60 * 1000;
const STAFF_TOKEN_CACHE_LIMIT = 256;
function rememberValidStaffToken(token) {
  if (!token) return;
  const now = Date.now();
  if (staffTokenCache.size >= STAFF_TOKEN_CACHE_LIMIT) {
    for (const [key, expiresAt] of staffTokenCache) {
      if (expiresAt <= now || staffTokenCache.size >= STAFF_TOKEN_CACHE_LIMIT) staffTokenCache.delete(key);
    }
  }
  staffTokenCache.set(token, now + STAFF_TOKEN_CACHE_MS);
}
async function validStaffToken(token, env) {
  if (!token) return false;
  if(token.startsWith('yg-google-')){try{const r=await fetch('https://staff.yayasangambut.org/api/webgis/introspect',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)});if(!r.ok)return false;const i=await r.json();return i.ok===true&&i.scope==='webgis-staff'&&Number(i.expiresAt)>Date.now();}catch{return false;}}
  const cachedUntil = staffTokenCache.get(token) || 0;
  if (cachedUntil > Date.now()) return true;
  staffTokenCache.delete(token);
  if (staffTokenChecks.has(token)) return staffTokenChecks.get(token);

  const check = (async () => {
    const upstream = new URL(env.APPS_SCRIPT_BASE);
    upstream.searchParams.set("page", "staff-reports"), upstream.searchParams.set("sessionToken", token);
    try {
      const response = await fetch(upstream.toString(), { headers: { accept: "application/json", "user-agent": "YG-GeoPortal-Cloudflare-RSPO/1.0" }, redirect: "follow" });
      if (!response.ok) return false;
      const data = normalizeJson(await response.json());
      const viewer = data?.viewer;
      const valid = Boolean(data) && true !== data.requiresLogin && false !== data.ok && !data.error && Array.isArray(data.reports) && Boolean(data.stats) && "object" == typeof data.stats && !Array.isArray(data.stats) && Boolean(viewer) && "object" == typeof viewer && !Array.isArray(viewer) && Boolean(String(viewer.username || "").trim()) && Boolean(String(viewer.role || "").trim());
      if (valid) rememberValidStaffToken(token);
      return valid;
    } catch {
      return false;
    } finally {
      staffTokenChecks.delete(token);
    }
  })();
  staffTokenChecks.set(token, check);
  return check;
}
export { validStaffToken, rememberValidStaffToken };
async function rspoGroupsApi(request, env) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  if (!await validStaffToken(token, env)) return staffJson({ ok: false, error: "unauthorized" }, 401);
  try {
    const object = await env.PUBLIC_SNAPSHOTS?.get("internal/rspo/riau-groups.geojson");
    if (!object) return staffJson({ ok: false, error: "overview_unavailable" }, 503, { "retry-after": "30" });
    const headers = new Headers();
    return object.writeHttpMetadata(headers), Object.entries(STAFF_API_HEADERS).forEach(([k, v]) => headers.set(k, v)), headers.set("content-type", "application/geo+json; charset=utf-8"), headers.set("cache-control", "private, max-age=300"), headers.set("vary", "Authorization"), headers.set("etag", object.httpEtag), headers.set("x-yg-data-source", "r2-private-route"), new Response("HEAD" === request.method ? null : object.body, { headers });
  } catch (error) {
    return console.error({ event: "rspo_groups_failed", message: error.message }), staffJson({ ok: false, error: "overview_unavailable" }, 503, { "retry-after": "30" });
  }
}
const PRIVATE_DATA_ROUTES = {
  "/api/staff/kampar/summary": ["internal/kampar/v1/summary.json", "application/json; charset=utf-8"],
  "/api/staff/kampar/2021.zip": ["internal/kampar/v1/2021.zip", "application/zip"],
  "/api/staff/kampar/2022.zip": ["internal/kampar/v1/2022.zip", "application/zip"],
  "/api/staff/kampar/2023.zip": ["internal/kampar/v1/2023.zip", "application/zip"],
  "/api/staff/kampar/2024.zip": ["internal/kampar/v1/2024.zip", "application/zip"],
  "/api/staff/kampar/2025.zip": ["internal/kampar/v1/2025.zip", "application/zip"],
  "/api/staff/dayun-workplan": ["internal/dayun/april-2026-2027-workplan.json", "application/json; charset=utf-8"],
  "/api/staff/dayun-member-roster": ["internal/dayun/kwt-mandiri-sejahtera-roster.json", "application/json; charset=utf-8"],
  "/api/staff/rtrw-riau-2018-2038": ["internal/spatial-planning/rtrw-riau-2018-2038.geojson", "application/geo+json; charset=utf-8"],
  "/api/staff/brg-pir-khg-riau": ["internal/restoration/PIR_per_KHG_BRG.zip", "application/geo+json; charset=utf-8", { kind: "brg-archive" }],
  "/api/staff/feg-sk130-riau": ["internal/peat/feg-sk130-riau.geojson", "application/geo+json; charset=utf-8"],
  "/api/staff/pptpkh-riau-2023": ["internal/land-reform/pptpkh-riau-2023.geojson", "application/geo+json; charset=utf-8"],
  "/api/staff/rdtr-bagansiapiapi-analysis": ["internal/spatial-planning/rdtr-bagansiapiapi-analysis.json", "application/json; charset=utf-8"],
  "/api/staff/rspo-companies": ["internal/rspo/riau-companies.geojson", "application/geo+json; charset=utf-8"],
  "/api/staff/pbph-riau": ["internal/pbph/riau.geojson", "application/geo+json; charset=utf-8"],
  "/api/staff/pbph-tree-cover-monitoring": ["internal/pbph/tree-cover-monitoring.json", "application/json; charset=utf-8"],
  "/api/staff/social-forestry-riau": ["internal/social-forestry/riau.geojson", "application/geo+json; charset=utf-8"],
  "/api/staff/social-forestry-sungai-linau-field-updates": ["internal/social-forestry/2942/field-updates.json", "application/json; charset=utf-8"],
  "/api/staff/social-forestry-sungai-linau-photo-20261104": ["internal/social-forestry/2942/pondok-20261104.png", "image/png"],
  "/api/staff/social-forestry-sungai-linau-photo-20261104-114630": ["internal/social-forestry/2942/logging-20261104-114630.png", "image/png"],
  "/api/staff/social-forestry-details": ["internal/social-forestry/details.json", "application/json; charset=utf-8"],
  "/api/staff/social-forestry-makmur-pesisir-analysis": ["internal/social-forestry/makmur-pesisir-spatial-analysis.json", "application/json; charset=utf-8"],
  "/api/staff/faperta-ur-data": ["internal/faperta/ur-data.json", "application/json; charset=utf-8"],
  "/api/staff/faperta-ur-site": ["internal/faperta/ur-site.geojson", "application/geo+json; charset=utf-8"],
  "/api/staff/pbph-documents": ["internal/pbph/documents.json", "application/json; charset=utf-8"],
  "/api/staff/fire-monthly-index": ["internal/fire-monthly/index.json", "application/json; charset=utf-8"],
  "/api/staff/phl-svlk-monthly-index": ["internal/phl-svlk-monthly/index.json", "application/json; charset=utf-8"]
};
const RIAU_GEOPORTAL_API_PREFIX = "/api/staff/riau-geoportal/";
const RIAU_GEOPORTAL_OBJECT_PREFIX = "internal/riau-geoportal/";
const RIAU_GEOPORTAL_CATALOG_KEY = `${RIAU_GEOPORTAL_OBJECT_PREFIX}catalog/current.json`;
const RIAU_GEOPORTAL_DISPLAY_MAX_BYTES = 12 * 1024 * 1024;
const RIAU_GEOPORTAL_DISPLAY_MAX_FEATURES = 25000;
const RIAU_GEOPORTAL_SOURCE_STORED_MAX_BYTES = 290 * 1024 * 1024;
const RIAU_GEOPORTAL_SOURCE_ORIGINAL_MAX_BYTES = 5 * 1024 * 1024 * 1024;
const DATASET_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function isRiauGeoportalApiPath(pathname) {
  return pathname.startsWith(RIAU_GEOPORTAL_API_PREFIX);
}
function riauGeoportalRoute(url) {
  if ("/api/staff/riau-geoportal/catalog" === url.pathname) {
    return { key: RIAU_GEOPORTAL_CATALOG_KEY, contentType: "application/json; charset=utf-8", kind: "catalog" };
  }
  const prefix = "/api/staff/riau-geoportal/datasets/";
  if (!url.pathname.startsWith(prefix)) return null;
  const rest = url.pathname.slice(prefix.length).split("/");
  if (2 !== rest.length || !DATASET_UUID_PATTERN.test(rest[0])) {
    return { error: "invalid_dataset_path", status: 400 };
  }
  const uuid = rest[0].toLowerCase(), kind = rest[1];
  if (!["manifest", "display", "source"].includes(kind)) return { error: "not_found", status: 404 };
  return { catalogKey: RIAU_GEOPORTAL_CATALOG_KEY, kind, uuid };
}
async function resolveRiauGeoportalObject(env, route) {
  if (route.key) return route;
  const catalogObject = await env.PUBLIC_SNAPSHOTS?.get(route.catalogKey);
  if (!catalogObject) return null;
  let catalog;
  try {
    catalog = JSON.parse(await catalogObject.text());
  } catch {
    throw new Error("invalid_riau_geoportal_catalog");
  }
  if (catalog?.access !== "staff_only" || catalog?.canonicalDatasetKey !== "datasetUuid" || !Array.isArray(catalog?.datasets)) {
    throw new Error("invalid_riau_geoportal_catalog");
  }
  const matches = catalog.datasets.filter(entry => String(entry?.datasetUuid || "").toLowerCase() === route.uuid);
  if (matches.length > 1) throw new Error("duplicate_riau_geoportal_catalog_uuid");
  if (matches.length !== 1) return null;
  const dataset = matches[0];
  if ("manifest" === route.kind) {
    return {
      contentType: "application/json; charset=utf-8",
      kind: route.kind,
      uuid: route.uuid,
      inline: {
        schemaVersion: catalog.schemaVersion,
        access: catalog.access,
        generatedAt: catalog.generatedAt,
        catalogRelease: { id: catalog.id, key: catalog?.catalog?.releaseKey || null },
        datasetUuid: route.uuid,
        objects: {
          source: dataset?.artifacts?.source?.available ? dataset.artifacts.source : null,
          display: dataset?.artifacts?.display?.available && dataset.artifacts.display.status === "ready" ? dataset.artifacts.display : null,
          metadata: dataset?.artifacts?.metadata?.available ? dataset.artifacts.metadata : null
        },
        dataset
      }
    };
  }
  const entry = dataset?.artifacts?.[route.kind], key = String(entry?.key || ""), sha256 = String(entry?.sha256 || "").toLowerCase();
  const compression = String(entry?.compression ?? "identity");
  if (!new Set(["identity", "gzip"]).has(compression)) return null;
  if ("display" === route.kind && compression !== "identity") return null;
  const expectedFile = "display" === route.kind
    ? "display.geojson"
    : compression === "gzip" ? "source.geojson.gz" : "source.geojson";
  const bytes = Number(entry?.bytes), featureCount = Number(entry?.featureCount ?? 0);
  if (!/^[0-9a-f]{64}$/.test(sha256)) return null;
  const expectedKey = `${RIAU_GEOPORTAL_OBJECT_PREFIX}datasets/${route.uuid}/releases/${sha256}/${expectedFile}`;
  if (entry?.available !== true || key !== expectedKey || entry?.kind && entry.kind !== route.kind) return null;
  if ("display" === route.kind && entry?.status !== "ready") return null;
  if (!Number.isSafeInteger(bytes) || bytes < 1) throw new Error("invalid_riau_geoportal_object_bytes");
  if ("source" === route.kind && bytes > RIAU_GEOPORTAL_SOURCE_STORED_MAX_BYTES) {
    throw new Error("riau_geoportal_source_object_too_large");
  }
  if (compression === "gzip") {
    const originalBytes = Number(entry?.originalBytes);
    if (entry?.contentType !== "application/gzip" || entry?.originalContentType !== "application/geo+json") return null;
    if (!/^[0-9a-f]{64}$/.test(String(entry?.originalSha256 || ""))) return null;
    if (!Number.isSafeInteger(originalBytes) || originalBytes < 1 || originalBytes > RIAU_GEOPORTAL_SOURCE_ORIGINAL_MAX_BYTES) {
      throw new Error("invalid_riau_geoportal_original_object_bytes");
    }
  } else if (entry?.contentType && entry.contentType !== "application/geo+json") return null;
  if ("display" === route.kind && (!Number.isSafeInteger(featureCount) || featureCount < 0 || featureCount > RIAU_GEOPORTAL_DISPLAY_MAX_FEATURES)) {
    throw new Error("invalid_riau_geoportal_display_feature_count");
  }
  return {
    key,
    contentType: compression === "gzip" ? "application/gzip" : "application/geo+json; charset=utf-8",
    kind: route.kind,
    uuid: route.uuid,
    bytes,
    featureCount,
    compression
  };
}
async function validDayunMemberToken(token) {
  if (!token.startsWith('yg-google-')) return false;
  try {
    const response = await fetch('https://staff.yayasangambut.org/api/kups/activities?group=dayun-rimba-sejahtera', { headers: { Authorization: 'Bearer '+token, Origin: 'https://webgisyg.id' }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) return false;
    const data = await response.json();
    return data.public !== true && Boolean(data.user?.email) && Array.isArray(data.events);
  } catch { return false; }
}
async function privateDataApi(request, env, url) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
  const allowed = url.pathname === '/api/staff/dayun-member-roster' ? await validDayunMemberToken(token) : await validStaffToken(token, env);
  if (!allowed) return staffJson({ ok: false, error: "unauthorized" }, 401);
  let route = PRIVATE_DATA_ROUTES[url.pathname];
  if (!route && isRiauGeoportalApiPath(url.pathname)) {
    const requested = riauGeoportalRoute(url);
    if (!requested) return staffJson({ ok: false, error: "not_found" }, 404);
    if (requested.error) return staffJson({ ok: false, error: requested.error }, requested.status);
    try {
      const resolved = await resolveRiauGeoportalObject(env, requested);
      if (!resolved) return staffJson({ ok: false, error: "data_unavailable" }, 503, { "retry-after": "30" });
      if (resolved.inline) {
        const value = JSON.stringify(resolved.inline);
        const headers = new Headers(STAFF_API_HEADERS);
        headers.set("content-type", resolved.contentType);
        headers.set("cache-control", "private, max-age=300");
        headers.set("vary", "Authorization");
        headers.set("content-length", String(new TextEncoder().encode(value).length));
        headers.set("x-yg-data-source", "r2-private-catalog");
        return new Response("HEAD" === request.method ? null : value, { headers });
      }
      route = [resolved.key, resolved.contentType, resolved];
    } catch (error) {
      return console.error({ event: "riau_geoportal_catalog_resolution_failed", message: error.message }), staffJson({ ok: false, error: "data_unavailable" }, 503, { "retry-after": "30" });
    }
  }
  if (!route && "/api/staff/fire-monthly-report" === url.pathname) {
    const month = String(url.searchParams.get("month") || "");
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return staffJson({ ok: false, error: "invalid_month" }, 400);
    route = [`internal/fire-monthly/${month}.json`, "application/json; charset=utf-8"];
  }
  if (!route && "/api/staff/phl-svlk-monthly-report" === url.pathname) {
    const month = String(url.searchParams.get("month") || "");
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return staffJson({ ok: false, error: "invalid_month" }, 400);
    route = [`internal/phl-svlk-monthly/${month}.json`, "application/json; charset=utf-8"];
  }
  if (!route) return staffJson({ ok: false, error: "not_found" }, 404);
  try {
    const object = await env.PUBLIC_SNAPSHOTS?.get(route[0]);
    if (!object) return staffJson({ ok: false, error: "data_unavailable" }, 503, { "retry-after": "30" });
    const versionedDataObject = ["source", "display"].includes(route[2]?.kind);
    const manifestBytes = Number(route[2]?.bytes || 0), actualBytes = Number(object.size);
    if (versionedDataObject && (!Number.isSafeInteger(actualBytes) || actualBytes < 1 || manifestBytes !== actualBytes)) {
      return staffJson({ ok: false, error: "data_integrity_error" }, 503, { "retry-after": "30" });
    }
    if ("display" === route[2]?.kind && actualBytes > RIAU_GEOPORTAL_DISPLAY_MAX_BYTES) {
      return staffJson({ ok: false, error: "display_too_large" }, 413);
    }
    const headers = new Headers();
    Object.entries(STAFF_API_HEADERS).forEach(([k, v]) => headers.set(k, v));
    headers.set("content-type", route[1]);
    headers.set("cache-control", url.pathname.startsWith("/api/staff/kampar/") || ['/api/staff/dayun-member-roster', '/api/staff/dayun-workplan'].includes(url.pathname) ? "private, no-store" : "private, max-age=300");
    headers.set("vary", "Authorization");
    headers.set("etag", object.httpEtag);
    headers.set("x-yg-data-source", "r2-private-route");
    if ("source" === route[2]?.kind) {
      const suffix = route[2].compression === "gzip" ? ".geojson.gz" : ".geojson";
      headers.set("content-disposition", `attachment; filename="riau-geoportal-${route[2].uuid}${suffix}"`);
    }
    if (route[2]?.kind === "brg-archive") {
      const filename = "PIR_per_KHG_BRG.geojson";
      if (!(actualBytes > 0 && actualBytes <= 8_000_000)) throw new Error("invalid_brg_archive_size");
      const entries = unzipSync(new Uint8Array(await object.arrayBuffer()), {
        filter: entry => entry.name === filename && entry.originalSize <= 12_000_000
      });
      const geometry = entries[filename];
      if (!geometry?.length) throw new Error("brg_geojson_missing");
      headers.set("content-length", String(geometry.length));
      return new Response(request.method === "HEAD" ? null : geometry, { headers });
    }
    if (actualBytes > 0) headers.set("content-length", String(actualBytes));
    return new Response("HEAD" === request.method ? null : object.body, { headers });
  } catch (error) {
    return console.error({ event: "private_data_failed", message: error.message }), staffJson({ ok: false, error: "data_unavailable" }, 503, { "retry-after": "30" });
  }
}
function enrich(objects, reports, updates) {
  if (!Array.isArray(objects.features) || !Array.isArray(reports.features)) throw new Error("invalid_feature_collection");
  const byReport = new Map(reports.features.map((f) => [String(f?.properties?.reportId || "").trim(), f?.properties || {}])), byObject = new Map(objects.features.map((f) => [String(f?.properties?.Object_ID || "").trim().toLowerCase(), f?.properties || {}]));
  for (const feature of objects.features) {
    const p = feature?.properties;
    if (!p) continue;
    const report = byReport.get(String(p.reportId || p.Source_Report_ID || "").trim());
    if (report) for (const key of ["reporterName", "organization", "targetFeatureProperties"]) void 0 !== report[key] && "" !== report[key] && (p[key] = report[key]);
  }
  let attached = 0;
  for (const feature of updates?.features || []) {
    const p = feature?.properties || {}, target = "object" == typeof p.targetFeatureProperties ? p.targetFeatureProperties : {}, object = byObject.get(String(target.Object_ID || p.Object_ID || "").trim().toLowerCase()), photos = Array.isArray(p.photos) ? p.photos.filter((url) => /^https?:\/\//i.test(String(url))) : [];
    object && photos.length && (object._ygPhotos = Array.from(/* @__PURE__ */ new Set([...Array.isArray(object._ygPhotos) ? object._ygPhotos : [], ...photos])), attached++);
  }
  return objects.publicUpdateAudit = { published: updates?.features?.length || 0, photosAttachedByPermanentObjectId: attached }, objects;
}
async function refresh(env, event) {
  if (!env.PUBLIC_SNAPSHOTS) throw new Error("r2_binding_missing");
  const base = env.APPS_SCRIPT_BASE, [raw, reports, prepost, updates] = await Promise.all([fetchJson(`${base}?page=objects`), fetchJson(`${base}?page=public-reports`), fetchJson(`${base}?page=prepost-live-summary&scope=active`), fetchJson(`${base}?page=public-updates`)]), now = (/* @__PURE__ */ new Date()).toISOString(), id = String(event.reportId || "publication").replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 80), version = `${now.replace(/[-:.TZ]/g, "")}-${id}`, objects = reconcileAramcoObjects(enrich(structuredClone(raw), reports, updates));
  objects.snapshotGeneratedAt = now;
  const dashboard = { type: "FeatureCollection", dashboardSnapshotVersion: 1, generatedAt: objects.generatedAt || now, snapshotGeneratedAt: now, featureCount: objects.features.length, source: "YG_MASTER_DATABASE_PUBLIC_SNAPSHOT", capacitySources: { reports, prepost }, features: objects.features.map((f) => ({ type: "Feature", properties: f?.properties || {} })) }, texts = { dashboard: JSON.stringify(dashboard), objects: JSON.stringify(objects) }, snapshots = {};
  for (const name of ["dashboard", "objects"]) {
    const data = "dashboard" === name ? dashboard : objects;
    snapshots[name] = { path: `/snapshots/${version}/${name}.json`, bytes: new TextEncoder().encode(texts[name]).length, sha256: await hash(texts[name]), featureCount: data.features.length, generatedAt: data.generatedAt || null };
  }
  await Promise.all(Object.entries(texts).map(([name, text]) => env.PUBLIC_SNAPSHOTS.put(`snapshots/${version}/${name}.json`, text, META)));
  const manifest = { schemaVersion: 1, service: "yg-webgis-public-data", version, publishedAt: now, trigger: { event: event.event || "report_published", reportId: event.reportId || null }, snapshots };
  return await env.PUBLIC_SNAPSHOTS.put("manifests/current.json", JSON.stringify(manifest), META), manifest;
}
var index_default = { async fetch(request, env) {
  const url = new URL(request.url), privateDataApiRoute = Boolean(PRIVATE_DATA_ROUTES[url.pathname]) || isRiauGeoportalApiPath(url.pathname) || "/api/staff/fire-monthly-report" === url.pathname || "/api/staff/phl-svlk-monthly-report" === url.pathname, staffApi = "/api/prepost/sessions" === url.pathname || "/api/prepost/session-detail" === url.pathname || "/api/staff/auth-result" === url.pathname || "/api/donor/programmes" === url.pathname || "/api/donor/admin-result" === url.pathname || "/api/staff/rspo-groups" === url.pathname || privateDataApiRoute;
  // Restrict Lanskap to explicitly migrated private data routes.
  const lanskapRoute = ["catalog", "manifest", "display", "source"].includes(riauGeoportalRoute(url)?.kind) ||
    (Object.hasOwn(PRIVATE_DATA_ROUTES, url.pathname) &&
      url.pathname.startsWith("/api/staff/kampar/")) || [
    "/api/staff/feg-sk130-riau",
    "/api/staff/brg-pir-khg-riau",
    "/api/staff/rdtr-bagansiapiapi-analysis",
    "/api/staff/rspo-companies",
    "/api/staff/social-forestry-riau",
    "/api/staff/social-forestry-sungai-linau-field-updates",
    "/api/staff/social-forestry-sungai-linau-photo-20261104",
    "/api/staff/social-forestry-sungai-linau-photo-20261104-114630",
    "/api/staff/social-forestry-details",
    "/api/staff/social-forestry-makmur-pesisir-analysis",
    "/api/staff/pbph-riau",
    "/api/staff/pbph-documents",
    "/api/staff/pbph-tree-cover-monitoring",
    "/api/staff/fire-monthly-index",
    "/api/staff/fire-monthly-report",
    "/api/staff/phl-svlk-monthly-index",
    "/api/staff/phl-svlk-monthly-report",
  ].includes(url.pathname);
  const donorRead = url.pathname === "/api/donor/programmes" || url.pathname === "/api/donor/admin-result";
  const psRead = url.pathname === "/api/staff/ps-inbox" && request.method !== "HEAD";
  if (((privateDataApiRoute && lanskapRoute) || donorRead || psRead) &&
      request.headers.get("Origin") === "https://lanskap.yayasangambut.org" &&
      ["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const result = request.method === "OPTIONS"
      ? new Response(null, { status: 204, headers: STAFF_API_HEADERS })
      : psRead ? await psInboxRead(request,env)
      : url.pathname === "/api/donor/programmes" ? await donorProgrammeApi(request, env)
      : url.pathname === "/api/donor/admin-result" ? await donorAdminResultApi(request, env, url)
      : await privateDataApi(request, env, url);
    const headers = new Headers(result.headers);
    headers.set("access-control-allow-origin", "https://lanskap.yayasangambut.org");
    headers.set("vary", "Origin");
    return new Response(result.body, { status: result.status, headers });
  }
  if ("OPTIONS" === request.method) return new Response(null, { status: 204, headers: staffApi ? STAFF_API_HEADERS : PUBLIC_HEADERS });
  if ("/internal/refresh" === url.pathname) {
    if ("POST" !== request.method) return json({ ok: false, error: "method_not_allowed" }, 405, { allow: "POST, OPTIONS" });
    if (!await authorized(request, env.REFRESH_TOKEN)) return json({ ok: false, error: "unauthorized" }, 401, { "cache-control": "no-store" });
    try {
      const manifest = await refresh(env, await request.json() || {});
      return json({ ok: true, version: manifest.version, publishedAt: manifest.publishedAt }, 200, { "cache-control": "no-store" });
    } catch (error) {
      return console.error({ event: "snapshot_refresh_failed", message: error.message }), json({ ok: false, error: "refresh_failed" }, 502, { "cache-control": "no-store" });
    }
  }
  if ("GET" !== request.method && "HEAD" !== request.method) return json({ ok: false, error: "method_not_allowed" }, 405, { allow: "GET, HEAD, OPTIONS" });
  if ("/health" === url.pathname) return json({ ok: true, service: "yg-webgis-public-data", environment: env.ENVIRONMENT }, 200, { "cache-control": "no-store" });
  if ("/api/staff/auth-result" === url.pathname) return staffAuthResultApi(env, url);
  if ("/api/donor/programmes" === url.pathname) return donorProgrammeApi(request, env);
  if ("/api/donor/admin-result" === url.pathname) return donorAdminResultApi(request, env, url);
  if ("/api/staff/rspo-groups" === url.pathname) return rspoGroupsApi(request, env);
  if (privateDataApiRoute) return privateDataApi(request, env, url);
  if (staffApi) return prepostStaffApi(request, env, url);
  const route = ROUTES[url.pathname];
  if (!route) return json({ ok: false, error: "not_found" }, 404, { "cache-control": "no-store" });
  try {
    const response2 = await fromR2(request, env, route);
    if (response2) return response2;
  } catch (error) {
    console.error({ event: "r2_read_failed", message: error.message });
  }
  const response = await fallback(request, env, route);
  return response || json({ ok: false, error: "snapshot_unavailable" }, 503, { "cache-control": "no-store", "retry-after": "60" });
} };
export {
  index_default as default
};


