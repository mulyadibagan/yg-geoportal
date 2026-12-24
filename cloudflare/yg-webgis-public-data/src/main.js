import {publication} from './dayun-publication.mjs';
import {registerApi} from './register-api.mjs';
export {HarapanRegister} from './register-api.mjs';
import {sid} from './sid.mjs';
import {apb} from './apb.mjs';
import {musrenbang} from './musrenbang.mjs';
import { handleD1Prepost, readDayunArchiveSummary, readD1PrepostResponses } from './prepost-d1.js';
import { uploadPrepostSnapshot, readPrepostSnapshot } from './prepost-sync.js';
import { prepostResponses } from './prepost-responses.js';
import {isRestorationRoute, handleRestoration} from './restoration-plans.mjs';
import {runFruitLinkJob} from './dayun-fruit-link-job.js';
export { DroneQueue } from './drone-queue.js';
import { meritechTile } from './meritech.js';
import baseWorker, { validStaffToken, rememberValidStaffToken } from './index.js';
import { staffLogin } from './staff-login.js';
import { isDroneRoute, handleDroneRequest } from './drone.js';

async function verifyResponseAdmin(token, env) {
  try {
    const google = token.startsWith('yg-google-');
    const url = new URL(google ? 'https://staff.yayasangambut.org/api/webgis/introspect' : env.APPS_SCRIPT_BASE);
    if (!google) {
      url.searchParams.set('page', 'staff-reports');
      url.searchParams.set('sessionToken', token);
    }
    const result = await fetch(url, {
      headers: google ? { Authorization: 'Bearer ' + token } : { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000)
    });
    if (!result.ok) return false;
    const data = await result.json();
    const identity = google ? data : data.viewer;
    if (String(identity?.email || '').trim().toLowerCase() !== 'mulyadi@yayasangambut.org') return false;
    return google
      ? data.ok === true && data.scope === 'webgis-staff' && Number(data.expiresAt) > Date.now()
      : data.ok !== false && !data.error && !data.requiresLogin && identity.username === 'mulyadi';
  } catch {
    return false;
  }
}

export default {
  async scheduled(controller, env, ctx) { ctx.waitUntil(runFruitLinkJob(env)); },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if(['/api/dayun-publication','/api/staff/dayun-publication'].includes(url.pathname))
      return publication(request,env,validStaffToken,verifyResponseAdmin);
    if(['/api/harapan-jaya/informasi','/api/harapan-jaya/pemerintahan','/api/harapan-jaya/register','/api/harapan-jaya/fasilitas'].includes(url.pathname))return registerApi(request,env);
    if(['/api/harapan-jaya/sid','/api/harapan-jaya/statistik'].includes(url.pathname))return sid(request,env.PUBLIC_SNAPSHOTS,token=>verifyResponseAdmin(token,env));
    if(url.pathname==='/api/harapan-jaya/apb')return apb(request,env.PUBLIC_SNAPSHOTS,token=>verifyResponseAdmin(token,env));
    if(url.pathname==='/api/harapan-jaya/musrenbang')return musrenbang(request,env.PUBLIC_SNAPSHOTS,token=>verifyResponseAdmin(token,env));
    if (url.pathname === '/api/prepost/remove-response') {
      return handleD1Prepost(request, env.PREPOST_DB, null, token => verifyResponseAdmin(token, env));
    }
    if (url.pathname === "/api/prepost/archive-summary") {
      return readDayunArchiveSummary(request, env.PREPOST_DB, url.searchParams.get('sessionId'));
    }
    if (url.pathname === "/api/prepost/sync") return uploadPrepostSnapshot(request, env);
    if (url.pathname === "/api/prepost/session-responses") return prepostResponses(request, env, validStaffToken, async (id, phase, bindings) =>
      await readD1PrepostResponses(bindings.PREPOST_DB, id, phase) || await readPrepostSnapshot(id, phase, bindings));
    if(['/dayun/live-work-counts.json','/dayun/new-planting.geojson'].includes(url.pathname)){
      const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, HEAD, OPTIONS','cache-control':'no-store','content-type':'application/json','x-content-type-options':'nosniff'};
      if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
      if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers});
      const stub=env.DRONE_QUEUE.get(env.DRONE_QUEUE.idFromName('dayun-live-counts-Agro_ABC'));
      const response=await stub.fetch(new Request('https://queue.internal/'+(url.pathname==='/dayun/new-planting.geojson'?'dayun-agro-map':'dayun-live-counts')+(url.searchParams.get('refresh')==='1'?'?refresh=1':'')));
      return new Response(request.method==='HEAD'?null:response.body,{status:response.status,headers});
    }
    if (isRestorationRoute(url.pathname)) return handleRestoration(request, env, validStaffToken);
    if(url.pathname.startsWith('/api/staff/meritech/tile/')) return meritechTile(request, env, validStaffToken);
    if(url.pathname==='/api/staff/login')return staffLogin(request,env,rememberValidStaffToken);
    if (isDroneRoute(url.pathname)) return handleDroneRequest(request, env, url, validStaffToken);
    return baseWorker.fetch(request, env, ctx);
  }
};

