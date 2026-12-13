import {today} from './services.mjs'
export const types=['Pindah dusun','Pindah keluar','Meninggal']
export function mutation(data,{person,kind,fields}){
 const require=(test,msg)=>{if(!test)throw Error(msg)}
 const moving=kind==='Pindah dusun',date=today()
 require(types.includes(kind)&&fields&&Object.keys(fields).sort().join(',')===(moving?'effective,no,rt,rw':'effective'),'Periksa rincian mutasi.')
 const {effective,no}=fields
 const next=structuredClone(data),p=next.people.find(x=>x.id===person)
 require(p&&!p.out,'Pilih warga aktif.')
 require(typeof effective==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(effective)&&Number.isFinite(Date.parse(effective))&&new Date(effective).toISOString().slice(0,10)===effective&&effective<=date&&effective>='2014-01-09'&&(!p.tanggal_lahir||!/^\d{4}-\d{2}-\d{2}$/.test(p.tanggal_lahir)||effective>=p.tanggal_lahir),'Periksa tanggal kejadian dan tanggal lahir.')
 const events=next.events??=[]
 const prior=events.filter(e=>e.person===person&&types.includes(e.kind)).at(-1)
 require(!prior||effective>=(prior.effective||prior.date),'Tanggal mendahului mutasi terakhir.')
 const event={person,kind,date,effective,from:p.dusun,previousFamily:p.kk}
 if(moving){
  const matches=next.families.filter(f=>f.no_kk===no)
  require(typeof no==='string'&&/^\d{16}$/.test(no)&&matches.length===1,'Nomor KK tujuan harus cocok dengan satu KK terdaftar.')
  const f=matches[0]
  require(String(f.dusun)!==String(p.dusun)&&/^[1-4]$/.test(f.dusun),'KK tujuan harus berada di dusun lain.')
  event.to=f.dusun;event.family=f.id
  require([fields.rt,fields.rw].every(x=>typeof x==='string'&&/^\d{1,4}$/.test(x)),'Isi RT dan RW tujuan dengan angka.')
  event.previousRT=p.rt;event.previousRW=p.rw
  p.dusun=f.dusun;p.kk=f.id;p.rt=fields.rt;p.rw=fields.rw
 }else p.out={kind,date:effective}
 delete p.verifiedAt
 events.push(event);next.date=date
 return next
}
