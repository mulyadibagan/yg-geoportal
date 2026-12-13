import {today} from './services.mjs'
export const letterTypes=['Keterangan domisili','Keterangan usaha','Surat pengantar','Surat keterangan']
export function currentLetter(v,p){
 return !!p?.verifiedAt&&!p.out&&v.person===p.id&&v.checked===p.verifiedAt&&v.nama===p.nama&&v.nik===p.nik&&v.dusun===p.dusun&&v.kk===p.kk&&v.rt===p.rt&&v.rw===p.rw&&v.lahir===p.tanggal_lahir&&v.sex===p.sex
}
export function draft(data,{person,fields}){
 const p=data.people.find(x=>x.id===person)
 if(!p?.verifiedAt||p.out||!/^\d{16}$/.test(p.nik)||!data.families.some(f=>f.id===p.kk&&String(f.dusun)===String(p.dusun)))throw Error('Verifikasi penduduk aktif dan hubungan KK terlebih dahulu.')
 if(!fields||Object.keys(fields).sort().join(',')!=='detail,purpose,type'||!letterTypes.includes(fields.type)||[fields.purpose,fields.detail].some(v=>typeof v!=='string'||v.length>240))throw Error('Periksa isian surat.')
 const type=fields.type,purpose=fields.purpose.trim(),detail=fields.detail.trim()
 if(!purpose||!detail&&type!==letterTypes[0])throw Error('Lengkapi keperluan dan rincian surat.')
 const next=structuredClone(data),date=today(),prefix='DRAF/HJ/'+date.slice(0,4)+'/'
 const used=new Set(next.letters.map(v=>v.number))
 let n=1,number
 do{number=prefix+String(n++).padStart(4,'0')}while(used.has(number))
 next.letters.push({id:crypto.randomUUID(),person,number,date,type,purpose,detail,nama:p.nama,nik:p.nik,dusun:p.dusun,kk:p.kk,rt:p.rt,rw:p.rw,lahir:p.tanggal_lahir,sex:p.sex,checked:p.verifiedAt})
 next.events.push({person,kind:'Surat',date,number})
 return next
}
