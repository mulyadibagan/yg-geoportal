import {today} from './services.mjs'
export const familyKinds=['KK baru','Pecah KK','Tambahkan ke KK','Tetapkan kepala keluarga']
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
export function household(data,{kind,person,fields}){
 const next=structuredClone(data),p=next.people.find(x=>x.id===person)
 check(p&&!p.out&&familyKinds.includes(kind)&&fields,'Pilih warga aktif.')
 const old=next.families.find(x=>x.id===p.kk)
 const [create,split,join,head]=familyKinds.map(k=>kind===k)
 check(Object.keys(fields).sort().join(',')===(head?'':split?'members,no':'no'),'Periksa isian keluarga.')
 const selected=[p]
 let target=old
 if(head){
  check(old&&old.headId!==person&&String(old.dusun)===String(p.dusun),'Pilih anggota aktif lain dalam KK ini.')
 }else{
  const {no}=fields
  check(typeof no==='string'&&/^\d{16}$/.test(no)&&!/^0+$/.test(no),'Isi nomor KK 16 digit.')
  const matches=next.families.filter(f=>String(f.no_kk)===no)
  if(join){
   check(matches.length===1&&matches[0]!==old,'Pilih satu KK tujuan lain yang terdaftar.')
   target=matches[0]
   check(String(target.dusun)===String(p.dusun),'Untuk dusun lain gunakan Pindah dusun.')
  }else{
   check(!matches.length,'Nomor KK sudah terdaftar.')
   check(create?!old:!!old,'Periksa hubungan KK asal.')
   if(split){
    check(Array.isArray(fields.members)&&fields.members.length<next.people.length,'Periksa anggota.')
    const ids=new Set([person,...fields.members])
    check(ids.size===fields.members.length+1,'Anggota terpilih ganda.')
    for(const id of fields.members){
     const x=next.people.find(x=>x.id===id)
     check(x&&!x.out&&x.kk===old.id&&String(x.dusun)===String(p.dusun),'Anggota harus aktif dalam KK asal.')
     selected.push(x)
    }
    check(next.people.some(x=>!x.out&&x.kk===old.id&&!ids.has(x.id)),'Sisakan sedikitnya satu anggota aktif di KK asal.')
   }
   target={id:crypto.randomUUID(),no_kk:no,dusun:p.dusun}
   next.families.push(target)
  }
 }
 next.date=today()
 for(const x of selected){
  const event={person:x.id,kind,date:next.date,previousFamily:x.kk,family:target.id}
  if(!head){
   if(old?.headId===x.id){event.previousHead=x.id;delete old.headId}
   x.kk=target.id
  }
  if(!join&&x===p){
   if(target.headId!=null){
    event.previousHead=target.headId
    const prior=next.people.find(r=>r.id===target.headId&&r.kk===target.id&&!r.out)
    if(prior)delete prior.verifiedAt
   }
   target.headId=x.id
  }
  delete x.verifiedAt
  next.events.push(event)
 }
 return next
}
