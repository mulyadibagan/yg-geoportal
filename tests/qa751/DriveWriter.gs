// Replace saveDriveQA in the private QA project only. Requires existing id and ring.
// Enable Advanced Drive v3. Explicit manifest scopes: drive.file and script.external_request.
// No DriveApp. Configure QA_FOLDER and QA_BASE (JSON array of the two JPEG IDs and
// GeoJSON ID in that order) in Script Properties after owner selection in Picker.
// This fixed test supports one additional pair. Never overwrite or delete a file.
function saveDriveQA(p) {
  if (!p || p.targetObjectId !== id || p.targetLayerId !== 'area_mangrove' ||
      p.reportType !== 'Tambah Foto Kegiatan' || p.sessionToken ||
      !Array.isArray(p.images) || p.images.length !== 2) throw Error('Invalid QA target');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const props = PropertiesService.getScriptProperties();
    const folder = props.getProperty('QA_FOLDER');
    const base = JSON.parse(props.getProperty('QA_BASE') || 'null');
    if (!folder || !Array.isArray(base) || base.length !== 3 || new Set(base).size !== 3)
      throw Error('QA configuration missing');
    const fields = 'id,name,parents,shared,trashed,mimeType,sha256Checksum';
    function inspect(fid,name,type) {
      const f = Drive.Files.get(fid,{fields});
      if(f.id !== fid || f.trashed !== false || f.shared !== false || f.name !== name ||
        f.mimeType !== type || (fid !== folder && (f.parents || []).join() !== folder))
        throw Error('Unexpected Drive target');
      return f;
    }
    inspect(folder,'Lanskap QA Foto 751','application/vnd.google-apps.folder');
    const hex = bytes => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,bytes)
      .map(b=>(b & 255).toString(16).padStart(2,'0')).join('');
    const photos = p.images.map(({dataUrl:v})=>{
      if(typeof v !== 'string' || !v.startsWith('data:image/jpeg;base64,/9j/') || v.length>300000)
        throw Error('Invalid JPEG');
      const bytes = Utilities.base64Decode(v.slice(23));
      return {bytes,hash:hex(bytes)};
    }).sort((a,b)=>a.hash.localeCompare(b.hash));
    if(photos[0].hash===photos[1].hash) throw Error('Duplicate photo');
    const prior = base.slice(0,2).map((fid,i)=>inspect(fid,'QA751-form-'+(i+1)+'.jpg','image/jpeg').sha256Checksum);
    const manifest=inspect(base[2],'QA751-form.geojson','application/geo+json');
    if(!prior.every(Boolean)||manifest.sha256Checksum!== '9c6ec3089419a182fc23763973ba28452a4332671d3a2d1bca4026ab953e9433') throw Error('Verify baseline');
    const matches=photos.filter(x=>prior.includes(x.hash)).length;
    if(matches===2) return 'QA751-form • 2 JPEG cocok • 0 berkas baru';
    if(matches) throw Error('Partial duplicate');
    const key=photos.map(x=>x.hash).join('/');
    let job=JSON.parse(props.getProperty('QA751_JOB')||'null');
    if(!job){
      job={key,folder,ids:Drive.Files.generateIds({count:3,space:'drive'}).ids};
      props.setProperty('QA751_JOB',JSON.stringify(job));
    }
    if(job.key!==key||job.folder!==folder) throw Error('QA slot occupied');
    let added=0;
    function put(i,name,bytes,type){
      const fid=job.ids[i];
      try {
        Drive.Files.create({id:fid,name,parents:[folder],mimeType:type},Utilities.newBlob(bytes,type,name),{fields:'id'});
        added++;
      } catch(e) {
        // Reuse a reserved ID only after validating its actual content below.
        if(!/409|already exists|conflict/i.test(String(e))) throw e;
      }
      if(inspect(fid,name,type).sha256Checksum!==hex(bytes)) throw Error('Checksum mismatch');
      return 'https://drive.google.com/file/d/'+fid+'/view';
    }
    const photoUrls=photos.map((x,i)=>put(i,'QA751-drive-'+(i+1)+'.jpg',x.bytes,'image/jpeg'));
    const feature={type:'Feature',properties:{Object_ID:id,targetObjectId:id,targetLayerId:p.targetLayerId,reportId:'QA751-drive',photoUrls},geometry:{type:'Polygon',coordinates:[ring]}};
    put(2,'QA751-drive.geojson',Utilities.newBlob(JSON.stringify(feature)).getBytes(),'application/geo+json');
    return id+' • 2 JPEG dan GeoJSON cocok • berkas baru '+added;
  } finally {lock.releaseLock()}
}
