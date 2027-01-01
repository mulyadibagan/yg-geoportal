// npm install --no-save miniflare@3.20250718.3
// node test.mjs path/to/synthetic-form-payload.json
import {Miniflare} from 'miniflare';
import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
const p=process.argv[2]?JSON.parse(read(process.argv[2])):{"reportType": "Tambah Foto Kegiatan", "targetLayerId": "area_mangrove", "targetObjectId": "MANGROVE-TELUK-PIYAI-PESISIR-MA-EARTH-2026-001", "clientSubmissionId": "yg-fixture751", "images": [{"dataUrl": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABgf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCLAGVxf//Z"}, {"dataUrl": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABv/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AIoAaD3/2Q=="}]};
const src=read('worker.mjs','utf8');
const mf=new Miniflare({modules:true,script:src.replace("const obj=await","if(i===1&&request.headers.has(\"Fail\"))throw Error();const obj=await"),compatibilityDate:'2025-06-01',d1Databases:['QA_DB'],r2Buckets:['QA_BUCKET'],bindings:{MODE:'qa751',QA_TOKEN:'local-test'}});
try {
  const db=await mf.getD1Database('QA_DB'),bucket=await mf.getR2Bucket('QA_BUCKET');
  await db.prepare(read('schema.sql','utf8')).run();
  const post=async (body=p,token='local-test',extra={})=>(await mf.dispatchFetch('https://internal/qa751/photo',{method:'POST',headers:{...extra,'Content-Length':String(Buffer.byteLength(JSON.stringify(body))),Authorization:'Bearer '+token},body:JSON.stringify(body)})).status;
  assert.equal(await post(p,'wrong'),403);
  assert.equal(await post({...p,targetObjectId:'other'}),400);
  assert.equal(await post({...p,images:[p.images[0],p.images[0]]}),400);
  assert.equal(await post(p,undefined,{Fail:"1"}),503);
  const row=()=>db.prepare('SELECT * FROM qa751_reports').all().then(x=>x.results);
  assert.equal((await row())[0].state,'pending');
  assert.equal((await bucket.list()).objects.length,1);
  assert.deepEqual((await Promise.all([post(),post()])).sort(),[200,201]);
  assert.equal(await post({...p,clientSubmissionId:'yg-new-request',images:[...p.images].reverse()}),200);
  assert.equal(await post({...p,images:[p.images[0],{"dataUrl": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCOALiMf//Z"}]}),409);
  const rows=await row();
  assert.equal(rows.length,1);
  assert.equal(rows[0].state,'ready');
  assert.equal(rows[0].object_id,p.targetObjectId);
  assert.deepEqual((await bucket.list()).objects.map(x=>x.key).sort(),JSON.parse(rows[0].photos).sort());
  console.log('PASS: auth, object, repeated image, interrupted upload, concurrent retries, reverse order, 1 D1 row, 2 R2 keys');
} finally { await mf.dispose(); }
