// Local test only. One ephemeral database and bucket per process.
import {Miniflare} from 'miniflare';
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const token=randomUUID();
const mf=new Miniflare({modules:true,script:readFileSync('worker.mjs','utf8'),compatibilityDate:'2025-06-01',d1Databases:['QA_DB'],r2Buckets:['QA_BUCKET'],bindings:{MODE:'qa751',QA_TOKEN:token}});
try {
 const db=await mf.getD1Database('QA_DB'), bucket=await mf.getR2Bucket('QA_BUCKET');
 await db.prepare(readFileSync('schema.sql','utf8')).run();
 for await(const body of createInterface({input:process.stdin})){
  const res=await mf.dispatchFetch('https://private/qa751/photo',{method:'POST',body,headers:{Authorization:'Bearer '+token,'Content-Length':String(Buffer.byteLength(body))}});
  const data=await res.json();
  const {results}=await db.prepare('SELECT * FROM qa751_reports').all();
  assert.equal(results.length,1);
  const [row]=results;
  assert.equal(row.fingerprint,data.id);
  assert.equal(row.object_id,JSON.parse(body).targetObjectId);
  assert.equal(row.state,'ready');
  const keys=(await bucket.list()).objects.map(o=>o.key);
  assert.equal(keys.length,2);
  assert.deepEqual(keys.sort(),JSON.parse(row.photos).sort());
  console.log(JSON.stringify({...data,status:res.status,object:row.object_id,count:keys.length}));
 }
} finally {await mf.dispose()}
