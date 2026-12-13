// Stable archive IDs match lingkungan.json. Keep the original coordinates for audit.
export const sites=[["Masjid",102.7921063,-0.4789415],["Surau",102.7905594,-0.4766687],["MTs",102.7894207,-0.4765933],["TK",102.7640604,-0.4632656],["Masjid",102.7637093,-0.4627575],["Gereja",102.7652662,-0.4597978],["SMP",102.7660367,-0.4583334],["Puskesmas",102.7680551,-0.455037],["Masjid",102.7676812,-0.4542624],["Masjid",102.7665315,-0.4538919],["Masjid",102.7757082,-0.455809],["SD",102.7753703,-0.4553226],["Kantor Desa",102.7655699,-0.4591562]]
export const outcomes=['Sesuai','Usulkan koreksi','Tidak ditemukan']
export function distance(point,lat,lon){
 const rad=Math.PI/180,a=(lat-point[2])*rad,b=(lon-point[1])*rad
 return Math.round(12742000*Math.asin(Math.min(1,Math.sqrt(Math.sin(a/2)**2+Math.cos(lat*rad)*Math.cos(point[2]*rad)*Math.sin(b/2)**2))))
}
export function validateVisit(v,now){
 if(!v||Object.keys(v).sort().join(',')!=='accuracy,at,id,lat,lon,note,result,version'||!Number.isInteger(v.id)||!sites[v.id-1]||!Number.isSafeInteger(v.version)||v.version<0||!outcomes.includes(v.result))return 'Periksa pilihan fasilitas dan hasil.'
 if(!Number.isFinite(v.lat)||Math.abs(v.lat)>90||!Number.isFinite(v.lon)||Math.abs(v.lon)>180||!Number.isFinite(v.accuracy)||v.accuracy<=0||v.accuracy>30)return 'Ambil ulang GPS di tempat terbuka. Akurasi harus 30 m atau lebih baik.'
 if(!Number.isFinite(v.at)||now-v.at>300000||v.at-now>60000)return 'Ambil ulang GPS dan periksa jam HP.'
 const delta=distance(sites[v.id-1],v.lat,v.lon)
 if(delta>2000)return 'Jarak lebih dari 2 km. Periksa pilihan titik.'
 if(delta>50&&v.result!=='Usulkan koreksi')return 'Dekati titik arsip hingga 50 m atau usulkan koreksi dari lokasi fasilitas.'
 if(typeof v.note!=='string'||v.note.length>300||v.result!=='Sesuai'&&!v.note.trim())return 'Isi alasan pemeriksaan, maksimal 300 karakter.'
 return ''
}
