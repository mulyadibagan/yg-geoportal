import {today} from './services.mjs'
import {currentLetter} from './surat.mjs'
export const agendaKind='Agenda surat keluar'
export function recordOutgoing(data,{person,fields}){
 const check=(ok,msg)=>{if(!ok)throw Error(msg)}
 check(fields&&Object.keys(fields).sort().join(',')==='address,issued,letter,number,office,signer,to','Periksa rincian agenda.')
 const {letter,issued,number,office,signer,to,address}=fields
 check(Object.values(fields).every(x=>typeof x==='string'&&x.length<=120&&x.trim()===x)&&number&&office&&signer&&to,'Lengkapi identitas surat.')
 const v=data.letters.find(x=>x.id===letter&&x.person===person)
 check(v&&currentLetter(v,data.people.find(x=>x.id===person)),'Periksa kembali draf dan verifikasi warga.')
 const date=today()
 check(/^\d{4}-\d{2}-\d{2}$/.test(issued)&&issued>=v.date&&issued<=date&&new Date(issued).toISOString().slice(0,10)===issued,'Periksa tanggal surat.')
 const key=n=>n.normalize('NFKC').toUpperCase().replace(/\s/g,'')
 check(!key(number).startsWith('DRAF')&&/[0-9]/.test(number),'Gunakan nomor resmi pada surat yang sudah disahkan.')
 const rows=data.events.filter(e=>e.kind===agendaKind)
 check(!rows.some(e=>e.letter===letter||key(e.number)===key(number)),'Draf atau nomor surat sudah tercatat.')
 const year=issued.slice(0,4)
 const ref=year+'/'+String(rows.filter(e=>e.issued.startsWith(year)).length+1).padStart(4,'0')
 const next=structuredClone(data)
 next.events.push({kind:agendaKind,person,date,ref,letter,issued,number,office,signer,to,address})
 return next
}
