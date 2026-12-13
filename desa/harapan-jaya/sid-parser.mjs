export function parseSid(sql){
 const tables={}
 for(const table of ['tweb_keluarga','tweb_penduduk','tweb_dusun']){
 const rows=[]
 for(const part of sql.split('INSERT INTO `'+table+'`').slice(1)){
 const end=part.indexOf('VALUES'), keys=part.slice(0,end).split('`').filter((_,i)=>i%2)
 const data=part.slice(end+6)
 let quote=false,token='',values=[]
 for(let i=0;i<data.length;i++){
 const c=data[i]
 if(quote&&c==='\\'){token+=data[++i];continue}
 if(c==="'"){if(quote&&data[i+1]==="'"){token+=c;i++}else quote=!quote;continue}
 if(!quote){
 if(c===';')break
 if(c==='('){values=[];token='';continue}
 if(c===','||c===')'){
 if(!values)continue
 values.push(token.trim()==='NULL'?'':token.trim());token=''
 if(c===')'){
 if(values.length!==keys.length)throw Error('Struktur kolom SID tidak cocok.')
 const row={}
 for(const k of ['id','nama','nik','kk','no_kk','dusun','sex','tanggal_lahir','rt','rw','nama_dusun','nomor','status_penduduk','status_keluarga'])if(keys.includes(k))row[k]=values[keys.indexOf(k)]
 rows.push(row);values=null
 }
 continue
 }
 }
 token+=c
 }
 }
 if(!rows.length)throw Error('Tabel SID tidak ditemukan.')
 tables[table]=rows
 }
 return tables
}