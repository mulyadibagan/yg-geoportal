import {today} from './services.mjs'
export const profileKind='Profil keluarga'
export const relations=['Belum tercatat','Suami','Istri','Anak','Menantu','Cucu','Orang tua','Mertua','Famili lain','Lainnya']
export const economy=['Belum didata','Kebutuhan dasar terpenuhi','Sebagian kebutuhan belum terpenuhi','Kebutuhan dasar belum terpenuhi']
export function familyProfile(data,{person,fields}){
 const check=(ok,msg)=>{if(!ok)throw Error(msg)}
 check(fields&&Object.keys(fields).sort().join(',')==='aid,condition,family,head,links','Periksa isian profil.')
 const {family,head,condition,links,aid}=fields
 const f=data.families.find(x=>x.id===family),members=data.people.filter(p=>p.kk===family&&!p.out)
 check(f&&members.some(p=>p.id===person)&&(f.headId??null)===head,'Buka kembali KK aktif.')
 check(economy.includes(condition)&&Array.isArray(links)&&links.length<=members.length,'Periksa kondisi keluarga.')
 const ids=new Set(members.map(p=>p.id))
 for(const pair of links){
  check(head!=null&&Array.isArray(pair)&&pair.length===2&&pair[0]!==head&&ids.delete(pair[0])&&relations.includes(pair[1]),'Periksa hubungan anggota dengan kepala keluarga.')
 }
 check(links.length===(head==null?0:members.length-1),'Lengkapi hubungan anggota.')
 const date=today(),previous=data.events.filter(e=>e.kind===profileKind&&e.family===family)
 if(aid!==null){
  check(aid&&Object.keys(aid).sort().join(',')==='program,received'&&typeof aid.program==='string'&&aid.program===aid.program.trim()&&aid.program.length>0&&aid.program.length<=80&&!/\d{12}/.test(aid.program),'Isi nama program tanpa nomor identitas.')
  check(typeof aid.received==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(aid.received)&&aid.received<=date&&Number.isFinite(Date.parse(aid.received))&&new Date(aid.received).toISOString().slice(0,10)===aid.received,'Periksa tanggal penerimaan.')
  const norm=s=>s.toLowerCase().replace(/\s+/g,' ')
  check(!previous.some(e=>e.aid?.received===aid.received&&norm(e.aid.program)===norm(aid.program)),'Penerimaan program tersebut sudah tercatat pada tanggal ini.')
 }
 const prior=previous.at(-1)
 check(aid||condition!==(prior?.condition||economy[0])||links.some(([id,r])=>r!==(prior?.head===head&&prior.links.find(x=>x[0]===id)?.[1]||relations[0])),'Belum ada perubahan profil.')
 const next=structuredClone(data)
 next.events.push({kind:profileKind,date,family,head,condition,links,aid})
 return next
}
