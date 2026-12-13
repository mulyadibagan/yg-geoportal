export const today=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,10)
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s&&s<=today()
export function change(db,v){
 const d=structuredClone(db)
 d.events??=[];d.letters??=[];d.plots??=[]
 const p=d.people.find(x=>x.id===v.person)
 const {kind,date}=v
 check(validDate(date)&&date>=d.date,'Tanggal pencatatan harus dari tanggal register hingga hari ini.')
 let id=p?.id
 if(['Kelahiran','Datang','Perbaikan','Pindah dusun'].includes(kind)){
 const edit=['Perbaikan','Pindah dusun'].includes(kind)
 check(!edit||p&&!p.out,'Pilih warga yang masih tercatat.')
 check(v.nama&&v.nama.length<=120&&/^[1-4]$/.test(v.dusun),'Lengkapi nama dan dusun.')
 check(!v.nik||/^\d{16}$/.test(v.nik),'NIK harus 16 digit atau kosong.')
 check(!v.nik||!d.people.some(x=>x.nik===v.nik&&x.id!==p?.id),'NIK sudah tercatat.')
 check(!v.lahir||validDate(v.lahir)&&v.lahir<=date,'Tanggal lahir tidak valid.')
 check(kind!=='Kelahiran'||v.lahir,'Isi tanggal lahir.')
 check(kind!=='Pindah dusun'||p.dusun!==v.dusun,'Pilih dusun tujuan yang berbeda.')
 check(kind!=='Perbaikan'||p.dusun===v.dusun,'Gunakan Pindah dusun untuk perpindahan.')
 check(/^\d{16}$/.test(v.no),'Isi nomor KK 16 digit.')
 let family=d.families.find(f=>f.no_kk===v.no)
 if(!family){
 check(v.newKK,'Nomor KK belum ditemukan. Tandai Buat KK untuk menambahkan keluarga.')
 family={id:crypto.randomUUID(),dusun:v.dusun,no_kk:v.no};d.families.push(family)
 }
 check(family.dusun===v.dusun,'Dusun pada KK berbeda.')
 const row={nama:v.nama,nik:v.nik,kk:family.id,dusun:v.dusun,tanggal_lahir:v.lahir,rt:v.rt,rw:v.rw,sex:v.sex}
 if(edit)Object.assign(p,row)
 else{id=crypto.randomUUID();d.people.push({...row,id})}
 }else{
 check(p,'Pilih warga dari daftar.')
 if(kind==='Meninggal'||kind==='Pindah keluar'){
 check(!p.out,'Mutasi keluar sudah dicatat.');p.out={date,kind}
 }else if(kind==='Surat'){
 check(!p.out&&v.purpose&&v.number,'Lengkapi nomor draf dan tujuan untuk warga yang masih tercatat.')
 check(!d.letters.some(x=>x.number===v.number),'Nomor draf sudah tercatat.')
 d.letters.push({id:crypto.randomUUID(),person:p.id,date,type:v.type,number:v.number,purpose:v.purpose,nama:p.nama,dusun:p.dusun})
 }else if(kind==='Bidang'){
 check(v.number&&v.area>0&&Number.isFinite(v.area)&&v.ring.length>=4,'Periksa nomor, luas dan titik batas.')
 check(!d.plots.some(x=>x.number===v.number),'Nomor surat tanah sudah tercatat.')
 d.plots.push({person:p.id,date,number:v.number,area:v.area,ring:v.ring,location:v.location})
 }else throw Error('Jenis layanan tidak dikenal.')
 }
 d.events.push({date,kind,person:id,recorded:new Date().toISOString()})
 if(!['Surat','Bidang'].includes(kind))d.date=date
 return d
}
export function polygon(text,layers){
 const ring=text.trim().split(/\n/).map(s=>s.trim().split(/[,\s]+/).map(Number))
 check(ring.length>=3&&ring.length<=300,'Masukkan 3–300 titik batas.')
 function inside([x,y],r){let yes=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [a,b]=r[i],[u,v]=r[j];if((b>y)!=(v>y)&&x<(u-a)*(y-b)/(v-b)+a)yes=!yes}return yes}
 check(ring.every(pt=>pt.length===2&&pt.every(Number.isFinite)&&layers.some(r=>inside(pt,r[0]))),'Periksa koordinat. Seluruh titik harus berada di dalam dusun.')
 if(String(ring[0])!==String(ring.at(-1)))ring.push(ring[0])
 check(Math.abs(ring.slice(1).reduce((s,[x,y],i)=>s+x*ring[i][1]-y*ring[i][0],0))>1e-12,'Bidang tidak memiliki luas.')
 return ring
}